import { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { SeismicStrikeScene } from '../../games/SeismicStrikeScene';
import { useAuthStore } from '../../stores/authStore';

export const SEISMIC_STRIKE_DURATION = 45;

export interface MinedMaterial {
  item_id: string;
  name: string;
  quantity: number;
  rarity: string;
}

export interface MiningResult {
  success: boolean;
  companion_uuid: string;
  score: number;
  tier: string;
  dust_gained: number;
  materials: MinedMaterial[];
  companion_bonus: { species: string; applied: boolean };
  dust_balance: number;
  cooldown_until: string;
}

export interface MiningGameCanvasProps {
  companionUuid: string;
  onGameComplete: (result: MiningResult) => void;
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
    return 'Mining Pit is on cooldown. Try again later.';
  }
  return `Mining submit failed (${resp.status}).`;
}

export function MiningGameCanvas({
  companionUuid,
  onGameComplete,
  onGameError,
  onCancel,
  onSubmittingChange,
}: MiningGameCanvasProps) {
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
      const message = 'You must be signed in to submit a mining run.';
      setSubmitError(message);
      setSubmittingState(false);
      onGameErrorRef.current(message);
      return;
    }

    setSubmittingState(true);
    setSubmitError(null);

    try {
      const resp = await fetch(`${import.meta.env.VITE_API_URL}/api/mining/submit`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          companion_uuid: companionUuid,
          score,
          duration_seconds: SEISMIC_STRIKE_DURATION,
        }),
      });

      if (resp.ok) {
        const result = (await resp.json()) as MiningResult;
        onGameCompleteRef.current(result);
        return;
      }

      const message = await readErrorDetail(resp);
      setSubmitError(message);
      onGameErrorRef.current(message);
    } catch {
      const message = 'Network error while submitting the mining run. Check your connection and retry.';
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

    submittedRef.current = false;
    lastScoreRef.current = null;
    setSubmittingState(false);
    setSubmitError(null);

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
      scene: [SeismicStrikeScene],
      backgroundColor: '#0C0805',
    });

    gameRef.current = game;
    game.scene.start('SeismicStrike', {
      config: {
        id: 'seismic_strike',
        name: 'Seismic Strike',
        species: 'any',
        stats: ['grit', 'focus'] as [string, string],
        difficulty: 'medium',
        duration: SEISMIC_STRIKE_DURATION,
      },
      onComplete: handleComplete,
    });

    return () => {
      if (gameRef.current) {
        gameRef.current.destroy(true);
        gameRef.current = null;
      }
    };
  }, [companionUuid, sessionToken]);

  const handleRetry = () => {
    if (submitting || lastScoreRef.current === null) return;
    void submitScore(lastScoreRef.current);
  };

  return (
    <div className={`minigame-canvas-container mining-canvas ${submitError ? 'is-finished' : ''}`}>
      <div ref={containerRef} className="minigame-canvas" hidden={Boolean(submitError)} />
      {submitting && (
        <div className="minigame-submit-overlay" role="status" aria-live="polite">
          Submitting mining results…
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
              Back to Mining Pit
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
