import { readFileSync } from 'fs';
import { resolve } from 'path';

const srcRoot = resolve(__dirname, '../../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('wallet currencies and Tek rename', () => {
  it('shows only Dust, Shards, and Tek on the Wallet currencies tab', () => {
    const wallet = readSrc('components/layout/WalletPanel.tsx');
    expect(wallet).toContain('currency-name">Dust');
    expect(wallet).toContain('currency-name">Shards');
    expect(wallet).toContain('currency-name">Tek');
    expect(wallet).toContain('alt="Tek"');
    expect(wallet).not.toContain('Cuboids');
    expect(wallet).not.toContain('$ELE');
    expect(wallet).not.toContain('ELE_48.png');
  });

  it('offers Dust ↔ Shards and Shards ↔ Tek conversion pairs only', () => {
    const convert = readSrc('components/layout/CurrencyConvertPanel.tsx');
    expect(convert).toContain("title: 'Dust ↔ Shards'");
    expect(convert).toContain("title: 'Shards ↔ Tek'");
    expect(convert).toContain('Shards and Tek convert both ways');
    expect(convert).not.toContain('Cuboids');
    expect(convert).not.toContain('Cuboid →');
    expect(convert).not.toContain('$ELE');
    expect(convert).not.toContain("title: 'Cuboid → $ELE'");
  });

  it('prices incubators and shop header balances in Tek', () => {
    const shop = readSrc('views/EconomyView.tsx');
    const labels = readSrc('lib/currencyLabels.ts');
    expect(labels).toContain("cuboid: 'Tek'");
    expect(shop).toContain("toLocaleString()} Tek");
    expect(shop).not.toContain('Cuboids');
    expect(shop).not.toContain('$ELE');
  });
});
