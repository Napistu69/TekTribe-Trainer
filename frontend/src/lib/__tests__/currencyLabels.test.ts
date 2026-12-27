import { currencyLabel, isDisconnectedCurrency, CURRENCY_LABELS } from '../currencyLabels';

describe('currency labels', () => {
  it('shows Dust, Shards, and Tek for the active loop', () => {
    expect(CURRENCY_LABELS.dust).toBe('Dust');
    expect(CURRENCY_LABELS.shard).toBe('Shards');
    expect(CURRENCY_LABELS.cuboid).toBe('Tek');
    expect(currencyLabel('cuboid')).toBe('Tek');
    expect(currencyLabel('shard')).toBe('Shards');
  });

  it('treats $ELE as disconnected and hides its label', () => {
    expect(isDisconnectedCurrency('ele')).toBe(true);
    expect(currencyLabel('ele')).toBe('');
    expect(isDisconnectedCurrency('cuboid')).toBe(false);
  });
});
