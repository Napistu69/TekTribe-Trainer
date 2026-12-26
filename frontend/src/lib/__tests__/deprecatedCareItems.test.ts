import { readFileSync } from 'fs';
import { resolve } from 'path';
import { DEPRECATED_CARE_ITEM_IDS, isDeprecatedCareItem } from '../deprecatedCareItems';

describe('deprecated Clean and Care Kit items', () => {
  it('flags sponge and care_kit as deprecated care items', () => {
    expect(DEPRECATED_CARE_ITEM_IDS.has('sponge')).toBe(true);
    expect(DEPRECATED_CARE_ITEM_IDS.has('care_kit')).toBe(true);
    expect(isDeprecatedCareItem('sponge')).toBe(true);
    expect(isDeprecatedCareItem('care_kit')).toBe(true);
    expect(isDeprecatedCareItem('meat')).toBe(false);
    expect(isDeprecatedCareItem('imprint_elixir')).toBe(false);
  });

  it('omits Sponge and Care Kit from Shop and Wallet inventory sources', () => {
    const srcRoot = resolve(__dirname, '../..');
    const shop = readFileSync(resolve(srcRoot, 'views/EconomyView.tsx'), 'utf8');
    const wallet = readFileSync(resolve(srcRoot, 'components/layout/WalletPanel.tsx'), 'utf8');
    expect(shop).toContain('isDeprecatedCareItem');
    expect(wallet).toContain('isDeprecatedCareItem');
    expect(shop).not.toContain("sponge: '🧽'");
    expect(shop).not.toContain("care_kit: '🧰'");
    expect(wallet).not.toContain("'sponge'");
    expect(wallet).not.toContain("'care_kit'");
    expect(wallet).not.toContain('Care Kit');
    expect(wallet).not.toContain('Sponge');
  });
});
