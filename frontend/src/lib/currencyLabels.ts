/** User-facing currency names. Internal API keys stay dust / shard / cuboid. */

export const CURRENCY_LABELS: Record<string, string> = {
  dust: 'Dust',
  shard: 'Shards',
  cuboid: 'Tek',
};

export function currencyLabel(currency: string | null | undefined): string {
  if (!currency) return '';
  if (currency === 'ele') return '';
  return CURRENCY_LABELS[currency] || currency;
}

export function isDisconnectedCurrency(currency: string | null | undefined): boolean {
  return currency === 'ele';
}
