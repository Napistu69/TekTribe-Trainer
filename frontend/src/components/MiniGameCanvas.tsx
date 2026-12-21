import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { BaseMiniGameScene } from '../games/BaseMiniGame';
import { TargetTapScene } from '../games/TargetTapScene';
import { RhythmGrazeScene } from '../games/RhythmGrazeScene';
import { ChargeLineScene } from '../games/ChargeLineScene';
import { SprintCourseScene } from '../games/SprintCourseScene';
import { SkyGlideScene } from '../games/SkyGlideScene';
import { AlphaResolveScene } from '../games/AlphaResolveScene';
import { useAuthStore } from '../stores/authStore';

interface GameEntry {
  scene: new () => BaseMiniGameScene;
  key: string;
}

const GAME_SCENE_MAP: Record<string, GameEntry> = {
  target_tap: { scene: TargetTapScene, key: 'TargetTap' },
  rhythm_graze: { scene: RhythmGrazeScene, key: 'RhythmGraze' },
  charge_line: { scene: ChargeLineScene, key: 'ChargeLine' },
  sprint_course: { scene: SprintCourseScene, key: 'SprintCourse' },
  sky_glide: { scene: SkyGlideScene, key: 'SkyGlide' },
  alpha_resolve: { scene: AlphaResolveScene, key: 'AlphaResolve' },
};

export interface TrainingResult {
  success: boolean;
  companion_uuid: string;
  game_id: string;
  score: number;
  stat_gains: Record<string, number>;
  imprint_gained: number;
  dust_gained: number;
  cooldown_until?: string | null;
}

export interface MiniGameCanvasProps {
  gameId: string;
  gameName: string;
  difficulty: string;
  duration: number;
  companionUuid: string;
  onGameComplete: (result: TrainingResult) => void;
  onGameError: (message: string) => void;
  onCancel: () => void;
  onSubmittingChange?: (submitting: boolean) => void;
}

async function readErrorDetail(resp: Response): Promise<string> {
  try {
    const body = await resp.json();
    if (typeof body?.detail === 'string' && body.detail.trim()) {
      return body.detail;
    }
    if (Array.isArray(body?.detail) && body.detail.length > 0) {
      const first = body.detail[0];
      if (typeof first?.msg === 'string') return first.msg;
    }
  } catch {
    // Fall through to the generic message.
  }
  if (resp.status === 429) {
    return 'Training is on cooldown. Try again later.';
  }
  return `Training submit failed (${resp.status}).`;
}

export function MiniGameCanvas({
  gameId,
  gameName,
  difficulty,
  duration,
  companionUuid,
  onGameComplete,
  onGameError,
  onCancel,
  onSubmittingChange,
}: MiniGameCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const submittedRef = useRef(false);
  const lastScoreRef = useRef<number | null>(null);
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const onGameCompleteRef = useRef(onGameComplete);
  const onGameErrorRef = useRef(onGameError);
  const onSubmittingChangeRef = useRef(onSubmittingChange);
  onGameCompleteRef.current = onGameComplete;
  onGameErrorRef.current = onGameError;
  onSubmittingChangeRef.current = onSubmittingChange;

  const setSubmittingState = (next: boolean) => {
    setSubmitting(next);
    onSubmittingChangeRef.current?.(next);
  };

  const submitScore = async (score: number) => {
    if (!sessionToken) {
      const message = 'You must be signed in to submit training.';
      setSubmitError(message);
      setSubmittingState(false);
      onGameErrorRef.current(message);
      return;
    }

    setSubmittingState(true);
    setSubmitError(null);

    try {
      const resp = await fetch(`${import.meta.env.VITE_API_URL}/api/training/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          companion_uuid: companionUuid,
          game_id: gameId,
          score,
          duration_seconds: duration,
        }),
      });

      if (resp.ok) {
        const result = (await resp.json()) as TrainingResult;
        onGameCompleteRef.current(result);
        return;
      }

      const message = await readErrorDetail(resp);
      setSubmitError(message);
      onGameErrorRef.current(message);
    } catch {
      const message = 'Network error while submitting training. Check your connection and retry.';
      setSubmitError(message);
      onGameErrorRef.current(message);
    } finally {
      setSubmittingState(false);
    }
  };

  const submitScoreRef = useRef(submitScore);
  submitScoreRef.current = submitScore;

  useEffect(() => {
    if (!containerRef.current) return;

    const gameEntry = GAME_SCENE_MAP[gameId];
    if (!gameEntry) {
      console.error(`Unknown game: ${gameId}`);
      return;
    }

    submittedRef.current = false;
    lastScoreRef.current = null;
    setSubmittingState(false);
    setSubmitError(null);

    const { scene: SceneClass, key: sceneKey } = gameEntry;

    const handleComplete = (score: number) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      lastScoreRef.current = score;
      void submitScoreRef.current(score);
    };

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: containerRef.current,
      width: 480,
      height: 320,
      scene: [SceneClass],
      backgroundColor: '#1a1a2e',
    });

    gameRef.current = game;

    game.scene.start(sceneKey, {
      config: { id: gameId, name: gameName, species: '', stats: ['focus', 'trick_skill'] as [string, string], difficulty, duration },
      onComplete: handleComplete,
    });

    return () => {
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, [gameId, gameName, difficulty, duration, companionUuid, sessionToken]);

  const handleRetry = () => {
    if (submitting || lastScoreRef.current === null) return;
    void submitScore(lastScoreRef.current);
  };

  return (
    <div className={`minigame-canvas-container ${submitError ? 'is-finished' : ''}`}>
      <div ref={containerRef} className="minigame-canvas" hidden={Boolean(submitError)} />
      {submitting && (
        <div className="minigame-submit-overlay" role="status" aria-live="polite">
          Submitting training results…
        </div>
      )}
      {submitting && (
        <div className="minigame-submit-status" role="status" aria-live="polite">
          Submitting training results…
        </div>
      )}
      {submitError && !submitting && (
        <div className="minigame-submit-error" role="alert">
          <p>{submitError}</p>
          <div className="minigame-submit-actions">
            <button className="btn-primary" type="button" onClick={handleRetry}>
              Retry
            </button>
            <button className="btn-secondary" type="button" onClick={onCancel}>
              Back to Training Hub
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
