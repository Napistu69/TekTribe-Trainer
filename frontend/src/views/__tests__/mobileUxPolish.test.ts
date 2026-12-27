import { readFileSync } from 'fs';
import { resolve } from 'path';

const srcRoot = resolve(__dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('mobile UX polish', () => {
  it('pins the Hatchery incubator panel above the egg shelf', () => {
    const hatchery = readSrc('views/HatcheryView.tsx');
    const incubatorAt = hatchery.indexOf('data-incubator-panel');
    const shelfAt = hatchery.indexOf('className="egg-shelf"');
    expect(incubatorAt).toBeGreaterThan(-1);
    expect(shelfAt).toBeGreaterThan(-1);
    expect(incubatorAt).toBeLessThan(shelfAt);
  });

  it('pins the Expeditions dispatch panel above the biome grid', () => {
    const explore = readSrc('views/ExploreView.tsx');
    const dispatchAt = explore.indexOf('data-dispatch-panel');
    const gridAt = explore.indexOf('className="biome-grid"');
    expect(dispatchAt).toBeGreaterThan(-1);
    expect(gridAt).toBeGreaterThan(-1);
    expect(dispatchAt).toBeLessThan(gridAt);
    expect(explore).not.toContain("view === 'detail'");
  });

  it('pins the Training detail panel above the minigame grid', () => {
    const training = readSrc('views/TrainingView.tsx');
    const detailAt = training.indexOf('data-training-detail');
    const gridAt = training.indexOf('className="minigame-grid"');
    expect(detailAt).toBeGreaterThan(-1);
    expect(gridAt).toBeGreaterThan(-1);
    expect(detailAt).toBeLessThan(gridAt);
  });

  it('keeps selected cards and eggs on a static ring without highlight animations', () => {
    const cards = readSrc('components/companions/companionCollectible.css');
    const css = readSrc('index.css');
    expect(cards).not.toContain('companion-foil-sheen');
    expect(cards).toContain('.companion-collectible.is-selected');
    expect(cards).toContain('0 0 0 2px var(--card-rarity)');
    expect(css).not.toMatch(/\.egg-visual\s*\{[^}]*animation:\s*bob/);
    expect(css).not.toMatch(/\.egg-card:hover\s*\{[^}]*transform:/);
  });

  it('bounds the Wallet modal and makes the body scrollable', () => {
    const css = readSrc('index.css');
    const panel = readSrc('components/layout/WalletPanel.tsx');
    expect(css).toContain('max-height: min(88dvh, 760px)');
    expect(css).toMatch(/\.wallet-modal\s*\{[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/\.wallet-panel\s*\{[^}]*flex-direction:\s*column/);
    expect(css).toMatch(/\.wallet-content\s*\{[^}]*min-height:\s*0/);
    expect(css).toMatch(/\.wallet-content\s*\{[^}]*overflow-y:\s*auto/);
    expect(css).toContain('-webkit-overflow-scrolling: touch');
    expect(css).toContain('padding: 0.2rem 0 calc(5.5rem + env(safe-area-inset-bottom, 0px))');
    expect(panel).toContain('wallet-panel');
    expect(panel).toContain('data-wallet-scroll');
  });
});
