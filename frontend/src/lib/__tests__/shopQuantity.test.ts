import {
  canBuyShopQuantity,
  maxShopQuantity,
  resolveShopQuantity,
  shopPurchaseTotal,
} from '../shopQuantity';

describe('shop quantity helpers', () => {
  it('computes Max from affordable amount and remaining cap', () => {
    expect(maxShopQuantity(80, 15)).toBe(5);
    expect(maxShopQuantity(1000, 60, 2)).toBe(2);
    expect(maxShopQuantity(10, 15)).toBe(1);
    expect(maxShopQuantity(180, 60, 0)).toBe(1);
  });

  it('resolves presets, custom input, and Max', () => {
    expect(resolveShopQuantity(1, 1, 12)).toBe(1);
    expect(resolveShopQuantity(5, 1, 12)).toBe(5);
    expect(resolveShopQuantity(10, 1, 12)).toBe(10);
    expect(resolveShopQuantity(50, 1, 12)).toBe(50);
    expect(resolveShopQuantity('custom', 7, 12)).toBe(7);
    expect(resolveShopQuantity('max', 1, 12)).toBe(12);
  });

  it('updates live total cost and blocks unaffordable or capped buys', () => {
    expect(shopPurchaseTotal(15, 5)).toBe(75);
    expect(canBuyShopQuantity({ balance: 80, unitPrice: 15, quantity: 5 })).toBe(true);
    expect(canBuyShopQuantity({ balance: 80, unitPrice: 15, quantity: 10 })).toBe(false);
    expect(canBuyShopQuantity({
      balance: 200,
      unitPrice: 60,
      quantity: 2,
      remainingCap: 1,
    })).toBe(false);
    expect(canBuyShopQuantity({
      balance: 0,
      unitPrice: 15,
      quantity: 1,
    })).toBe(false);
  });
});
