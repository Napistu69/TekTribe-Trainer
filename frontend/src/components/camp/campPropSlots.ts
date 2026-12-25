/** Modular Camp prop slots so future textured GLB meshes can swap in cleanly. */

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

export const CAMP_FEATHERED_PERCH = { x: -2.18, z: -2.62 };
export const CAMP_FURRY_PLINTH = { x: 4.62, z: 1.42 };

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
    x: 0.15,
    z: -4.85,
    yaw: 0,
    surfaceY: 1.08,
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
