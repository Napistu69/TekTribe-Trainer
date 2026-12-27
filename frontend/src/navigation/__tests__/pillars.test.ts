import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  CAMP_TABS,
  HATCHERY_TABS,
  LEGACY_REDIRECTS,
  PILLAR_TABS,
  SHOP_TABS,
  hubTabPath,
  isPillarActive,
  resolveHubTab,
} from '../pillars';

const srcRoot = resolve(__dirname, '../..');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('five-pillar navigation', () => {
  it('exposes exactly five Glass Doctrine tabs', () => {
    expect(PILLAR_TABS.map((tab) => tab.label)).toEqual([
      'Map',
      'Explore',
      'Hatchery',
      'Camp',
      'Shop',
    ]);
    expect(PILLAR_TABS.map((tab) => tab.path)).toEqual([
      '/',
      '/world',
      '/hatchery',
      '/camp',
      '/economy',
    ]);
    expect(PILLAR_TABS.map((tab) => tab.image)).toEqual([
      '/assets/icons/nav_map.png',
      '/assets/icons/nav_explore.png',
      '/assets/icons/nav_hatchery.png',
      '/assets/icons/nav_camp.png',
      '/assets/icons/nav_shop.png',
    ]);
  });

  it('highlights the matching pillar, including nested and query-tab routes', () => {
    expect(isPillarActive('map', '/')).toBe(true);
    expect(isPillarActive('map', '/overseer')).toBe(true);
    expect(isPillarActive('explore', '/world')).toBe(true);
    expect(isPillarActive('hatchery', '/hatchery')).toBe(true);
    expect(isPillarActive('hatchery', '/nursery')).toBe(true);
    expect(isPillarActive('camp', '/camp')).toBe(true);
    expect(isPillarActive('camp', '/training')).toBe(true);
    expect(isPillarActive('camp', '/camp/expeditions/void_center')).toBe(true);
    expect(isPillarActive('hatchery', '/camp/expeditions/void_center')).toBe(false);
    expect(isPillarActive('shop', '/economy')).toBe(true);
    expect(isPillarActive('shop', '/forge')).toBe(true);
    expect(isPillarActive('map', '/world')).toBe(false);
    expect(isPillarActive('shop', '/hatchery')).toBe(false);
  });
});

describe('segmented hub tabs', () => {
  it('defaults Hatchery, Camp, and Shop tabs and honors ?tab=', () => {
    expect(resolveHubTab('', HATCHERY_TABS, 'incubator')).toBe('incubator');
    expect(resolveHubTab('?tab=nursery', HATCHERY_TABS, 'incubator')).toBe('nursery');
    expect(resolveHubTab('tab=training', CAMP_TABS, 'roster')).toBe('training');
    expect(resolveHubTab('?tab=expeditions', CAMP_TABS, 'roster')).toBe('expeditions');
    expect(CAMP_TABS).toEqual(['roster', 'training', 'expeditions']);
    expect(resolveHubTab('?tab=forge', SHOP_TABS, 'shop')).toBe('forge');
    expect(resolveHubTab('?tab=wallet', SHOP_TABS, 'shop')).toBe('wallet');
    expect(resolveHubTab('?tab=unknown', SHOP_TABS, 'shop')).toBe('shop');
  });

  it('keeps default hub URLs clean', () => {
    expect(hubTabPath('/hatchery', 'incubator', 'incubator')).toBe('/hatchery');
    expect(hubTabPath('/hatchery', 'nursery', 'incubator')).toBe('/hatchery?tab=nursery');
    expect(hubTabPath('/camp', 'training', 'roster')).toBe('/camp?tab=training');
    expect(hubTabPath('/camp', 'expeditions', 'roster')).toBe('/camp?tab=expeditions');
    expect(hubTabPath('/economy', 'forge', 'shop')).toBe('/economy?tab=forge');
  });
});

describe('legacy route redirects', () => {
  it('preserves old URLs by redirecting into the new hubs', () => {
    expect(LEGACY_REDIRECTS['/nursery']).toBe('/hatchery?tab=nursery');
    expect(LEGACY_REDIRECTS['/training']).toBe('/camp?tab=training');
    expect(LEGACY_REDIRECTS['/forge']).toBe('/economy?tab=forge');
    expect(LEGACY_REDIRECTS['/explore']).toBe('/world');
  });

  it('wires those redirects in App and keeps WorldView lazy-loaded', () => {
    const app = readSrc('App.tsx');
    expect(app).toContain('Navigate to={LEGACY_REDIRECTS[\'/nursery\']}');
    expect(app).toContain('Navigate to={LEGACY_REDIRECTS[\'/training\']}');
    expect(app).toContain('Navigate to={LEGACY_REDIRECTS[\'/forge\']}');
    expect(app).toContain('Navigate to={LEGACY_REDIRECTS[\'/explore\']}');
    expect(app).toContain("lazy(() => import('./views/WorldView'))");
    expect(app).not.toMatch(/import \{ WorldView \}/);
    expect(app).not.toContain('ExploreView');
  });

  it('lazy-loads TrainingView inside the Camp hub', () => {
    const campHub = readSrc('views/CampHubView.tsx');
    expect(campHub).toContain("lazy(() => import('./TrainingView'))");
    expect(campHub).toContain('<Suspense');
  });

  it('adds Expeditions as the third Camp tab and lazy-loads the revived ExploreView', () => {
    const campHub = readSrc('views/CampHubView.tsx');
    expect(campHub).toContain("label: 'Expeditions'");
    expect(campHub).toContain("lazy(() => import('./ExploreView'))");
    expect(campHub).toContain("tab === 'expeditions'");
    expect(campHub).toContain('<ExpeditionsView embedded />');
  });
});

describe('ExploreView module', () => {
  it('keeps ExploreView available as the Camp Expeditions tab', () => {
    const explore = readSrc('views/ExploreView.tsx');
    const catalog = readSrc('lib/expeditionCatalog.ts');
    const hook = readSrc('hooks/useExpeditions.ts');
    const biome = readSrc('views/BiomeExpeditionView.tsx');
    expect(explore).toContain('export function ExploreView');
    expect(catalog).toContain('total_dust_gained');
    expect(catalog).toContain('total_shards_gained');
    expect(catalog).toContain('total_cuboids_gained');
    expect(catalog).toContain('eggs_gained');
    expect(catalog).toContain('companion_results');
    expect(hook).toContain('/api/expeditions/dispatch');
    expect(hook).toContain('/collect');
    expect(hook).toContain('/cancel');
    expect(hook).toContain('maturation_progress');
    expect(explore).toContain('/ 2');
    expect(biome).toContain('MAX_PARTIES_PER_MAP');
  });
});

describe('Sanctuary Hub landing', () => {
  it('keeps MapView free of Three.js/WebGL imports and launches Stonecrest Edge', () => {
    const map = readSrc('views/MapView.tsx');
    expect(map).toContain('Enter Stonecrest Edge');
    expect(map).toContain("navigate('/world')");
    expect(map).toContain('/economy?tab=forge');
    expect(map).toContain("route: '/hatchery'");
    expect(map).toContain("route: '/camp'");
    expect(map).toContain("route: '/overseer'");
    expect(map).not.toMatch(/from ['"]three['"]/);
    expect(map).not.toMatch(/@react-three\/fiber/);
    expect(map).not.toContain('WorldView');
    expect(map).not.toContain('WorldCanvas');
  });
});
