export const SHOP_MAX_QUANTITY = 9999;

export type ShopQtyMode = 1 | 5 | 10 | 50 | 'custom' | 'max';

export const SHOP_QTY_PRESETS = [1, 5, 10, 50] as const;

export function maxAffordableQuantity(balance: number, unitPrice: number): number {
  if (unitPrice <= 0) return 0;
  return Math.max(0, Math.floor(balance / unitPrice));
}

export function remainingPurchaseCap(
  remainingCap: number | null | undefined,
): number {
  if (remainingCap == null) return SHOP_MAX_QUANTITY;
  return Math.max(0, remainingCap);
}

export function maxShopQuantity(
  balance: number,
  unitPrice: number,
  remainingCap?: number | null,
): number {
  const maxAffordable = maxAffordableQuantity(balance, unitPrice);
  const cap = remainingPurchaseCap(remainingCap);
  return Math.max(1, Math.min(maxAffordable, cap, SHOP_MAX_QUANTITY));
}

export function resolveShopQuantity(
  mode: ShopQtyMode,
  customQty: number,
  maxQty: number,
): number {
  if (mode === 'custom') {
    const parsed = Number.isFinite(customQty) ? customQty : 1;
    return Math.max(1, Math.min(SHOP_MAX_QUANTITY, parsed));
  }
  if (mode === 'max') return Math.max(1, maxQty);
  return mode;
}

export function shopPurchaseTotal(unitPrice: number, quantity: number): number {
  return unitPrice * quantity;
}

export function canBuyShopQuantity(options: {
  balance: number;
  unitPrice: number;
  quantity: number;
  remainingCap?: number | null;
}): boolean {
  const { balance, unitPrice, quantity, remainingCap } = options;
  if (quantity < 1) return false;
  if (maxAffordableQuantity(balance, unitPrice) < 1) return false;
  if (remainingCap != null && remainingCap < 1) return false;
  if (remainingCap != null && quantity > remainingCap) return false;
  return balance >= shopPurchaseTotal(unitPrice, quantity);
}
