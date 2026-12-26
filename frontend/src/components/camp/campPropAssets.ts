/** Final Ember-Hearth Clearing camp prop GLBs — metadata only, no Three.js. */

export interface CampPropAsset {
  id: 'hearth' | 'shelter' | 'standing-stone' | 'trough' | 'beacon-plinth';
  glb: string;
  fileName: string;
  sha256: string;
  sizeM: { width: number; depth: number; height: number };
}

export const CAMP_HEARTH_GLB = '/assets/3d/camp/camp-hearth_v03.glb';
export const CAMP_SHELTER_GLB = '/assets/3d/camp/camp-shelter_v02.glb';
export const CAMP_STANDING_STONE_GLB = '/assets/3d/camp/camp-standing-stone_v02.glb';
export const CAMP_TROUGH_GLB = '/assets/3d/camp/camp-trough_v03.glb';
export const CAMP_BEACON_PLINTH_GLB = '/assets/3d/camp/camp-beacon-plinth_v03.glb';

export const CAMP_BEACON_PLINTH_TOP_Y = 0.85;
export const CAMP_RELIC_HOVER_Y = 1.3;
export const CAMP_RELIC_HOVER_MIN_Y = 1.25;
export const CAMP_RELIC_HOVER_MAX_Y = 1.35;

export const CAMP_PROP_ASSETS: CampPropAsset[] = [
  {
    id: 'hearth',
    glb: CAMP_HEARTH_GLB,
    fileName: 'camp-hearth_v03.glb',
    sha256: '5988c9bea23adb157393168a2f663b81eca54c869a6ed46c9a038a1aa52a5b50',
    sizeM: { width: 1.7, depth: 1.7, height: 0.35 },
  },
  {
    id: 'shelter',
    glb: CAMP_SHELTER_GLB,
    fileName: 'camp-shelter_v02.glb',
    sha256: '20d674ad61edd91d2cb04045b4e1df87aa7526a7f7efaf4b8f15d357b3e42e5b',
    sizeM: { width: 3.2, depth: 2.2, height: 2.4 },
  },
  {
    id: 'standing-stone',
    glb: CAMP_STANDING_STONE_GLB,
    fileName: 'camp-standing-stone_v02.glb',
    sha256: '7b880b5aa3422a06674562c273867d3d5c28c656efb161a6871b6d27c113f76f',
    sizeM: { width: 0.6, depth: 0.45, height: 2.2 },
  },
  {
    id: 'trough',
    glb: CAMP_TROUGH_GLB,
    fileName: 'camp-trough_v03.glb',
    sha256: '0a236d37d6056ffe3ddd330cde3f3d2f95c9b47a43b9c0994cd972636de7908d',
    sizeM: { width: 1.4, depth: 0.7, height: 0.45 },
  },
  {
    id: 'beacon-plinth',
    glb: CAMP_BEACON_PLINTH_GLB,
    fileName: 'camp-beacon-plinth_v03.glb',
    sha256: '57d59c1cff3ee688dee668a908cb9d18bc814596d87a73086044aa190d5f2916',
    sizeM: { width: 0.8, depth: 0.8, height: 0.85 },
  },
];

export function campPropAsset(id: CampPropAsset['id']): CampPropAsset | undefined {
  return CAMP_PROP_ASSETS.find((asset) => asset.id === id);
}

export function standingStoneYaw(index: number, inward: number): number {
  const variation = ((index % 5) - 2) * 0.11 + (index % 2 === 0 ? 0.07 : -0.04) + index * 0.015;
  return inward + variation;
}
