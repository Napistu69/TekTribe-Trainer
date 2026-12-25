/** Perched Sanctuary Shepherd guides — metadata only, no Three.js. */

export type CampShepherdId = 'feathered-shepherd' | 'furry-shepherd';

export interface CampShepherdGuide {
  id: CampShepherdId;
  glb: string;
  idleClip: 'Idle';
  sourceHeightM: number;
  targetHeight: number;
  idlePhase: number;
  perchSlotId: string;
  title: string;
  role: string;
  callout: string;
  flavor: string;
}

export const SHEPHERD_SOURCE_HEIGHT_M = 0.0655;
export const SHEPHERD_TARGET_HEIGHT = 0.6;
export const SHEPHERD_HEIGHT_MIN = 0.55;
export const SHEPHERD_HEIGHT_MAX = 0.65;

export const CAMP_SHEPHERD_GUIDES: CampShepherdGuide[] = [
  {
    id: 'feathered-shepherd',
    glb: '/assets/3d/companions/feathered-shepherd_v02.glb',
    idleClip: 'Idle',
    sourceHeightM: SHEPHERD_SOURCE_HEIGHT_M,
    targetHeight: SHEPHERD_TARGET_HEIGHT,
    idlePhase: 0,
    perchSlotId: 'feathered-perch',
    title: 'Feathered Shepherd',
    role: 'Flock Keeper',
    callout: 'Feathered Shepherd · Flock Keeper',
    flavor: 'Watches the canopy roost and keeps the flock close to the fire.',
  },
  {
    id: 'furry-shepherd',
    glb: '/assets/3d/companions/furry-shepherd_v02.glb',
    idleClip: 'Idle',
    sourceHeightM: SHEPHERD_SOURCE_HEIGHT_M,
    targetHeight: SHEPHERD_TARGET_HEIGHT,
    idlePhase: 1.15,
    perchSlotId: 'furry-plinth',
    title: 'Furry Shepherd',
    role: 'Herd Guardian',
    callout: 'Furry Shepherd · Herd Guardian',
    flavor: 'Stands the forage edge and keeps the herd from wandering duskward.',
  },
];

export function campShepherdById(id: string | null | undefined): CampShepherdGuide | null {
  if (!id) return null;
  return CAMP_SHEPHERD_GUIDES.find((guide) => guide.id === id) ?? null;
}

export function shepherdWorldScale(
  nativeHeight: number,
  targetHeight = SHEPHERD_TARGET_HEIGHT,
): number {
  const height = Math.max(nativeHeight, 1e-6);
  return targetHeight / height;
}

export function shepherdHeightInRange(height: number): boolean {
  return height >= SHEPHERD_HEIGHT_MIN - 1e-4 && height <= SHEPHERD_HEIGHT_MAX + 1e-4;
}

export function shepherdCallout(id: CampShepherdId): { title: string; flavor: string } {
  const guide = campShepherdById(id);
  if (!guide) {
    return { title: 'Sanctuary Shepherd', flavor: 'A quiet keeper of the Ember-Hearth.' };
  }
  return { title: guide.callout, flavor: guide.flavor };
}

export function nextShepherdFocus(
  current: CampShepherdId | null,
  clicked: CampShepherdId | null,
): CampShepherdId | null {
  if (!clicked) return current;
  return clicked;
}

export function dismissShepherdFocus(
  reason: 'reset' | 'companion' | 'same-shepherd',
  current: CampShepherdId | null,
): CampShepherdId | null {
  if (reason === 'reset' || reason === 'companion') return null;
  return current;
}
