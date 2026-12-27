export function remainingMsUntil(hatchReadyAt: string | null | undefined, now = Date.now()): number {
  if (!hatchReadyAt) return 0;
  const ready = Date.parse(hatchReadyAt);
  if (Number.isNaN(ready)) return 0;
  return Math.max(0, ready - now);
}

export function formatIncubationCountdown(remainingMs: number): string {
  const total = Math.max(0, Math.ceil(remainingMs / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function incubatorUsesLabel(usesRemaining: number | null | undefined, usesTotal: number | null | undefined, isPermanent: boolean): string {
  if (isPermanent || usesTotal == null) return 'Unlimited';
  return `${usesRemaining ?? 0} / ${usesTotal}`;
}

export function hatchErrorMessage(detail: unknown, fallback = 'Failed to hatch egg'): string {
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (detail && typeof detail === 'object') {
    const record = detail as { message?: unknown; remaining_seconds?: unknown };
    if (typeof record.message === 'string' && record.message.trim()) return record.message;
    if (typeof record.remaining_seconds === 'number') {
      return `Egg is still incubating (${record.remaining_seconds}s remaining)`;
    }
  }
  return fallback;
}
