/** Legacy Clean / Care Kit items removed from cards, Shop, and Wallet. */
export const DEPRECATED_CARE_ITEM_IDS = new Set(['sponge', 'care_kit']);

export function isDeprecatedCareItem(itemId: string): boolean {
  return DEPRECATED_CARE_ITEM_IDS.has(itemId);
}
