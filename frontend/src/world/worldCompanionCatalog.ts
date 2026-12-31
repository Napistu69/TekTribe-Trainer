import {
  CAMP_GLB_SPECIES,
  campCreatureLook,
  resolveCampSpecies,
} from '../components/camp/campCreatureCatalog';

export const WORLD_FIELD_SPECIES = [
  'dodo',
  'parasaur',
  'ankylo',
  'raptor',
  'dilo',
  'trike',
  'stego',
  'carno',
  'rex',
  'spino',
  'allo',
  'mantis',
  'ptera',
  'argent',
] as const;

export type WorldFieldSpecies = (typeof WORLD_FIELD_SPECIES)[number];

export interface WorldCompanionLook {
  species: WorldFieldSpecies;
  label: string;
  glb: string;
  idle: string;
  walk: string | null;
  action: string | null;
  scale: number;
  yawOffset: number;
  hoverY: number;
  followAhead: number;
  followSide: number;
  shadowRadius: number;
  flying: boolean;
}

const LABELS: Record<WorldFieldSpecies, string> = {
  dodo: 'Dodo',
  parasaur: 'Parasaur',
  ankylo: 'Ankylo',
  raptor: 'Raptor',
  dilo: 'Dilo',
  trike: 'Trike',
  stego: 'Stego',
  carno: 'Carno',
  rex: 'Rex',
  spino: 'Spino',
  allo: 'Allo',
  mantis: 'Mantis',
  ptera: 'Ptera',
  argent: 'Argent',
};

/** Field scales keep existing Dodo / Parasaur / Ankylo sizes and seat the other 11 beside the first-person camera. */
const WORLD_SCALE: Record<WorldFieldSpecies, number> = {
  dodo: 1,
  parasaur: 0.52,
  ankylo: 1,
  raptor: 1.02,
  dilo: 0.98,
  trike: 0.46,
  stego: 0.58,
  carno: 0.52,
  rex: 0.5,
  spino: 0.34,
  allo: 0.4,
  mantis: 0.54,
  ptera: 0.4,
  argent: 0.36,
};

const FOLLOW: Record<WorldFieldSpecies, { ahead: number; side: number }> = {
  dodo: { ahead: 1.35, side: 2.4 },
  parasaur: { ahead: 2.15, side: 2.6 },
  ankylo: { ahead: 2.55, side: 2.8 },
  raptor: { ahead: 1.85, side: 2.5 },
  dilo: { ahead: 1.9, side: 2.55 },
  trike: { ahead: 3.15, side: 3.25 },
  stego: { ahead: 3.05, side: 3.2 },
  carno: { ahead: 3.0, side: 3.15 },
  rex: { ahead: 3.55, side: 3.7 },
  spino: { ahead: 3.65, side: 3.8 },
  allo: { ahead: 3.45, side: 3.6 },
  mantis: { ahead: 2.05, side: 2.65 },
  ptera: { ahead: 2.35, side: 2.85 },
  argent: { ahead: 2.55, side: 3.05 },
};

const SHADOW: Record<WorldFieldSpecies, number> = {
  dodo: 0.48,
  parasaur: 0.62,
  ankylo: 0.72,
  raptor: 0.5,
  dilo: 0.5,
  trike: 0.86,
  stego: 0.82,
  carno: 0.78,
  rex: 0.98,
  spino: 1.05,
  allo: 0.96,
  mantis: 0.58,
  ptera: 0.7,
  argent: 0.78,
};

export function isWorldFieldSpecies(species: string): species is WorldFieldSpecies {
  const resolved = resolveCampSpecies(species);
  return (WORLD_FIELD_SPECIES as readonly string[]).includes(resolved);
}

export function resolveWorldFieldSpecies(species: string | null | undefined): WorldFieldSpecies {
  const resolved = resolveCampSpecies(species ?? 'dodo');
  return isWorldFieldSpecies(resolved) ? resolved : 'dodo';
}

export function worldCompanionLook(species: string): WorldCompanionLook {
  const resolved = resolveWorldFieldSpecies(species);
  const camp = campCreatureLook(resolved);
  const flying = resolved === 'ptera' || resolved === 'argent';
  return {
    species: resolved,
    label: LABELS[resolved],
    glb: camp.glb ?? `/assets/3d/creatures/${resolved}.glb`,
    idle: camp.idle ?? `${LABELS[resolved]}_Idle`,
    walk: camp.walk,
    action: camp.greet,
    scale: WORLD_SCALE[resolved],
    yawOffset: camp.yawOffset,
    hoverY: flying ? camp.hoverY : 0,
    followAhead: FOLLOW[resolved].ahead,
    followSide: FOLLOW[resolved].side,
    shadowRadius: SHADOW[resolved],
    flying,
  };
}

export function worldCompanionFollow(species: string): { ahead: number; side: number } {
  const look = worldCompanionLook(species);
  return { ahead: look.followAhead, side: look.followSide };
}

export const WORLD_GLB_PATHS = WORLD_FIELD_SPECIES.map((species) => worldCompanionLook(species).glb);

export function worldCatalogMatchesCamp(): boolean {
  return CAMP_GLB_SPECIES.every((species) => {
    const camp = campCreatureLook(species);
    const world = worldCompanionLook(species);
    return (
      world.glb === camp.glb
      && world.idle === camp.idle
      && world.walk === camp.walk
      && world.action === camp.greet
      && world.yawOffset === camp.yawOffset
      && (world.flying ? world.hoverY === camp.hoverY : world.hoverY === 0)
    );
  });
}
