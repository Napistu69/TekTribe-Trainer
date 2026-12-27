import {
  formatIncubationCountdown,
  hatchErrorMessage,
  incubatorUsesLabel,
  remainingMsUntil,
} from '../incubatorCountdown';

describe('incubator countdown helpers', () => {
  it('formats mm:ss under an hour and hh:mm:ss afterwards', () => {
    expect(formatIncubationCountdown(65_000)).toBe('01:05');
    expect(formatIncubationCountdown(3_661_000)).toBe('01:01:01');
  });

  it('computes remaining milliseconds from hatch_ready_at', () => {
    const now = Date.parse('2026-12-27T00:00:00.000Z');
    expect(remainingMsUntil('2026-12-27T00:00:15.000Z', now)).toBe(15_000);
    expect(remainingMsUntil('2026-12-26T23:59:00.000Z', now)).toBe(0);
  });

  it('labels permanent and disposable charges', () => {
    expect(incubatorUsesLabel(null, null, true)).toBe('Unlimited');
    expect(incubatorUsesLabel(2, 3, false)).toBe('2 / 3');
  });

  it('reads premature hatch errors that include remaining seconds', () => {
    expect(hatchErrorMessage({ message: 'Egg is still incubating (12s remaining)', remaining_seconds: 12 }))
      .toContain('12s remaining');
  });
});
