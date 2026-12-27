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

  it('routes the biome grid to dedicated expedition pages', () => {
    const explore = readSrc('views/ExploreView.tsx');
    const catalog = readSrc('lib/expeditionCatalog.ts');
    expect(explore).toContain('className="biome-grid"');
    expect(explore).toContain('biomeExpeditionPath');
    expect(explore).not.toContain('data-dispatch-panel');
    expect(catalog).toContain('/camp/expeditions/${zoneId}');
    expect(explore).toContain("document.querySelector('.app-content')?.scrollTo({ top: 0 })");
  });

  it('renders the dedicated biome page with the Landscape hero before dispatch controls', () => {
    const biome = readSrc('views/BiomeExpeditionView.tsx');
    const catalog = readSrc('lib/expeditionCatalog.ts');
    const app = readSrc('App.tsx');
    const heroAt = biome.indexOf('biome-detail-hero');
    const landscapeAt = biome.indexOf('biomeLandscapeSrc');
    const lockAt = biome.indexOf('data-lock-panel');
    const dispatchAt = biome.indexOf('data-dispatch-panel');
    const historyAt = biome.indexOf('Expedition History');
    expect(app).toContain('path="camp/expeditions/:biomeId"');
    expect(heroAt).toBeGreaterThan(-1);
    expect(landscapeAt).toBeGreaterThan(-1);
    expect(catalog).toContain('_Landscape.avif');
    expect(heroAt).toBeLessThan(lockAt);
    expect(lockAt).toBeLessThan(dispatchAt);
    expect(dispatchAt).toBeLessThan(historyAt);
    expect(biome).toContain('← Back');
    expect(biome).toContain('/camp?tab=expeditions');
    expect(biome).toContain("document.querySelector('.app-content')?.scrollTo({ top: 0 })");
    expect(biome).toContain('2h');
    expect(biome).toContain('Possible Rewards');
    expect(biome).not.toContain('$ELE');
    expect(biome).not.toContain('Cuboids');
  });

  it('scrolls Hatchery and Training .app-content to the top on selection', () => {
    const hatchery = readSrc('views/HatcheryView.tsx');
    const training = readSrc('views/TrainingView.tsx');
    expect(hatchery).toContain("document.querySelector('.app-content')?.scrollTo({ top: 0, behavior: 'smooth' })");
    expect(training).toContain("document.querySelector('.app-content')?.scrollTo({ top: 0, behavior: 'smooth' })");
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
