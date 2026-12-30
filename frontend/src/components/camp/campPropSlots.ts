/** Modular Camp prop slots so textured GLB meshes can swap in cleanly. */

import {
  CAMP_BEACON_PLINTH_GLB,
  CAMP_HEARTH_GLB,
  CAMP_SHELTER_GLB,
  CAMP_STANDING_STONE_GLB,
  CAMP_TROUGH_GLB,
} from './campPropAssets';
import {
  CAMP_BEACON,
  CAMP_FEATHERED_PERCH,
  CAMP_FURRY_PLINTH,
  CAMP_HEARTH,
  CAMP_SHELTER,
  CAMP_STANDING_STONES,
  CAMP_TROUGH,
} from './campRoaming';

export type CampPropKind =
  | 'terrain'
  | 'hearth'
  | 'shelter'
  | 'trough'
  | 'standing-stone'
  | 'beacon-plinth'
  | 'beacon-relic'
  | 'perch'
  | 'plinth'
  | 'boulder-ring'
  | 'fern-tuft';

export interface CampPropSlot {
  id: string;
  kind: CampPropKind;
  x: number;
  z: number;
  yaw: number;
  surfaceY: number;
  glb: string | null;
  fallback: string;
}

export { CAMP_FEATHERED_PERCH, CAMP_FURRY_PLINTH };

export function inwardYaw(x: number, z: number): number {
  return Math.atan2(-x, -z);
}

export const CAMP_PROP_SLOTS: CampPropSlot[] = [
  {
    id: 'clearing-terrain',
    kind: 'terrain',
    x: 0,
    z: 0,
    yaw: 0,
    surfaceY: 0,
    glb: null,
    fallback: 'sculpted-moss-clearing',
  },
  {
    id: 'hearth',
    kind: 'hearth',
    x: CAMP_HEARTH.x,
    z: CAMP_HEARTH.z,
    yaw: 0,
    surfaceY: 0,
    glb: CAMP_HEARTH_GLB,
    fallback: 'basalt-fire-ring',
  },
  {
    id: 'shelter',
    kind: 'shelter',
    x: CAMP_SHELTER.x,
    z: CAMP_SHELTER.z,
    yaw: inwardYaw(CAMP_SHELTER.x, CAMP_SHELTER.z),
    surfaceY: 0,
    glb: CAMP_SHELTER_GLB,
    fallback: 'timber-canopy',
  },
  {
    id: 'trough',
    kind: 'trough',
    x: CAMP_TROUGH.x,
    z: CAMP_TROUGH.z,
    yaw: inwardYaw(CAMP_TROUGH.x, CAMP_TROUGH.z),
    surfaceY: 0,
    glb: CAMP_TROUGH_GLB,
    fallback: 'stone-forage-trough',
  },
  ...CAMP_STANDING_STONES.map((stone, index) => ({
    id: stone.id,
    kind: 'standing-stone' as const,
    x: stone.x,
    z: stone.z,
    yaw: inwardYaw(stone.x, stone.z),
    surfaceY: 0,
    glb: CAMP_STANDING_STONE_GLB,
    fallback: `basalt-standing-stone-${index}`,
  })),
  {
    id: 'beacon-plinth',
    kind: 'beacon-plinth',
    x: CAMP_BEACON.x,
    z: CAMP_BEACON.z,
    yaw: inwardYaw(CAMP_BEACON.x, CAMP_BEACON.z),
    surfaceY: 0.85,
    glb: CAMP_BEACON_PLINTH_GLB,
    fallback: 'basalt-beacon-plinth',
  },
  {
    id: 'feathered-perch',
    kind: 'perch',
    x: CAMP_FEATHERED_PERCH.x,
    z: CAMP_FEATHERED_PERCH.z,
    yaw: inwardYaw(CAMP_FEATHERED_PERCH.x, CAMP_FEATHERED_PERCH.z),
    surfaceY: 1.28,
    glb: null,
    fallback: 'sandstone-ledge-timber-beam',
  },
  {
    id: 'furry-plinth',
    kind: 'plinth',
    x: CAMP_FURRY_PLINTH.x,
    z: CAMP_FURRY_PLINTH.z,
    yaw: inwardYaw(CAMP_FURRY_PLINTH.x, CAMP_FURRY_PLINTH.z),
    surfaceY: 0.64,
    glb: null,
    fallback: 'basalt-sandstone-plinth',
  },
  {
    id: 'beacon-relic',
    kind: 'beacon-relic',
    x: CAMP_BEACON.x,
    z: CAMP_BEACON.z,
    yaw: 0,
    surfaceY: 1.3,
    glb: '/assets/3d/guides/ae-relic_v02.glb',
    fallback: 'gold-octahedron',
  },
];

export function campPropSlot(id: string): CampPropSlot | undefined {
  return CAMP_PROP_SLOTS.find((slot) => slot.id === id);
}

export function campSlotsAwaitingGlb(): CampPropSlot[] {
  return CAMP_PROP_SLOTS.filter((slot) => slot.glb === null && slot.kind !== 'terrain');
}

export function campTexturedPropSlots(): CampPropSlot[] {
  return CAMP_PROP_SLOTS.filter((slot) => Boolean(slot.glb) && slot.kind !== 'beacon-relic');
}
