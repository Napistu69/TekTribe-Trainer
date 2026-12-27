import { readFileSync } from 'fs';
import { resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { ShopQuantityControls } from '../ShopQuantityControls';
import { shopPurchaseTotal } from '../../../lib/shopQuantity';

const srcRoot = resolve(__dirname, '../../..');

describe('shop quantity controls', () => {
  it('renders the editable quantity input and ×1 ×5 ×10 ×50 Max presets', () => {
    const html = renderToStaticMarkup(
      <ShopQuantityControls
        itemKey="meat"
        qtyMode={1}
        customQty={1}
        resolvedQty={1}
        maxDisabled={false}
        onMode={() => undefined}
        onCustom={() => undefined}
      />,
    );
    expect(html).toContain('data-shop-qty="meat"');
    expect(html).toContain('inputMode="numeric"');
    expect(html).toContain('min="1"');
    expect(html).toContain('×1');
    expect(html).toContain('×5');
    expect(html).toContain('×10');
    expect(html).toContain('×50');
    expect(html).toContain('Max');
    expect(html.indexOf('×1')).toBeLessThan(html.indexOf('×5'));
    expect(html.indexOf('×5')).toBeLessThan(html.indexOf('×10'));
    expect(html.indexOf('×10')).toBeLessThan(html.indexOf('×50'));
    expect(html.indexOf('×50')).toBeLessThan(html.indexOf('Max'));
  });

  it('shows a custom quantity and disables Max when the cap is reached', () => {
    const html = renderToStaticMarkup(
      <ShopQuantityControls
        itemKey="aetheric_permanent"
        qtyMode="custom"
        customQty={2}
        resolvedQty={2}
        maxDisabled
        onMode={() => undefined}
        onCustom={() => undefined}
      />,
    );
    expect(html).toContain('value="2"');
    expect(html).toContain('disabled=""');
    expect(shopPurchaseTotal(60, 2)).toBe(120);
  });

  it('wires Shop cards to quantity controls, live totals, and bulk purchase payloads', () => {
    const shop = readFileSync(resolve(srcRoot, 'views/EconomyView.tsx'), 'utf8');
    const css = readFileSync(resolve(srcRoot, 'index.css'), 'utf8');
    expect(shop).toContain('ShopQuantityControls');
    expect(shop).toContain('maxShopQuantity');
    expect(shop).toContain('shopPurchaseTotal');
    expect(shop).toContain('JSON.stringify({ item_id: itemId, quantity })');
    expect(shop).toContain('JSON.stringify({ rarity, quantity })');
    expect(shop).toContain('JSON.stringify({ incubator_type: incubatorType, quantity })');
    expect(shop).toContain('data-shop-total');
    expect(css).toContain('.shop-qty-btn');
    expect(css).toContain('.shop-card-buy-row');
    expect(css).toMatch(/@media \(max-width: 640px\)[\s\S]*\.shop-qty-btn/);
  });
});
