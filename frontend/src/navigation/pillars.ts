import { getNavIcon } from '../utils/uiIcons';

export type PillarId = 'map' | 'explore' | 'hatchery' | 'camp' | 'shop';

export interface PillarTab {
  id: PillarId;
  label: string;
  image: string;
  path: string;
}

export const PILLAR_TABS: PillarTab[] = [
  { id: 'map', label: 'Map', image: getNavIcon('map'), path: '/' },
  { id: 'explore', label: 'Explore', image: getNavIcon('explore'), path: '/world' },
  { id: 'hatchery', label: 'Hatchery', image: getNavIcon('hatchery'), path: '/hatchery' },
  { id: 'camp', label: 'Camp', image: getNavIcon('camp'), path: '/camp' },
  { id: 'shop', label: 'Shop', image: getNavIcon('shop'), path: '/economy' },
];

export const HATCHERY_TABS = ['incubator', 'nursery'] as const;
export const CAMP_TABS = ['roster', 'training', 'expeditions'] as const;
export const SHOP_TABS = ['shop', 'forge', 'wallet'] as const;

export type HatcheryTab = (typeof HATCHERY_TABS)[number];
export type CampTab = (typeof CAMP_TABS)[number];
export type ShopTab = (typeof SHOP_TABS)[number];

export const LEGACY_REDIRECTS: Record<string, string> = {
  '/nursery': '/hatchery?tab=nursery',
  '/training': '/camp?tab=training',
  '/forge': '/economy?tab=forge',
  '/explore': '/world',
  '/mining': '/world',
};

export function resolveHubTab<T extends string>(
  search: string,
  allowed: readonly T[],
  fallback: T,
): T {
  const raw = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('tab');
  return allowed.includes(raw as T) ? (raw as T) : fallback;
}

export function isPillarActive(id: PillarId, pathname: string): boolean {
  switch (id) {
    case 'map':
      return pathname === '/' || pathname === '/overseer';
    case 'explore':
      return pathname === '/world' || pathname === '/explore' || pathname === '/mining';
    case 'hatchery':
      return pathname === '/hatchery' || pathname === '/nursery';
    case 'camp':
      return pathname === '/camp' || pathname.startsWith('/camp/') || pathname === '/training';
    case 'shop':
      return pathname === '/economy' || pathname === '/forge';
    default:
      return false;
  }
}

export function hubTabPath(basePath: string, tab: string, defaultTab: string): string {
  return tab === defaultTab ? basePath : `${basePath}?tab=${tab}`;
}
