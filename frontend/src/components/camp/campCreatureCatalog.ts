export interface CampCreatureLook {
  species: string;
  glb: string | null;
  idle: string | null;
  walk: string | null;
  greet: string | null;
  scale: number;
  roamPadding: number;
  body: string;
  accent: string;
  belly: string;
  plan: 'biped' | 'quad' | 'flyer' | 'dodo' | 'raptor' | 'parasaur' | 'ankylo' | 'stego' | 'rex' | 'dilo' | 'carno';
}

export const CAMP_STEGO_GLB = '/assets/3d/creatures/stego_v03.glb';
export const CAMP_STEGO_SHA256 = '90e0384a3d925a46fde58ea586dea492cd80ddb9d45af476f3f3b2b336cecc35';
export const CAMP_STEGO_FILE = 'stego_v03.glb';
export const CAMP_STEGO_IDLE = 'Stego_Idle';
export const CAMP_STEGO_WALK = 'Stego_Walk';
export const CAMP_STEGO_TAIL_SWIPE = 'Stego_TailSwipe';
export const CAMP_STEGO_SOURCE_SIZE_M = { width: 0.995, length: 4.466, height: 1.919 } as const;
export const CAMP_STEGO_SCALE = 0.56;
export const CAMP_REX_GLB = '/assets/3d/creatures/rex_v04.glb';
export const CAMP_REX_SHA256 = 'ad04f3195cfeceefd73e47b171d8d71bc6d8c3e7848fc208f0f5ca2770de9c45';
export const CAMP_REX_FILE = 'rex_v04.glb';
export const CAMP_REX_IDLE = 'Rex_Idle';
export const CAMP_REX_WALK = 'Rex_Walk';
export const CAMP_REX_ROAR_BITE = 'Rex_RoarBite';
export const CAMP_REX_SOURCE_SIZE_M = { width: 2.145, length: 6.187, height: 2.648 } as const;
export const CAMP_REX_SCALE = 0.54;
export const CAMP_PARASAUR_GLB = '/assets/3d/creatures/parasaur_v08.glb';
export const CAMP_PARASAUR_SHA256 = '7f1c01c0ebba81e4aa1e9c98db3fec890ee1d91d0f80a5ddbae60c2a67333a1b';
export const CAMP_PARASAUR_FILE = 'parasaur_v08.glb';
export const CAMP_PARASAUR_IDLE = 'Parasaur_Idle';
export const CAMP_PARASAUR_WALK = 'Parasaur_Walk';
export const CAMP_PARASAUR_SONAR_PING = 'Parasaur_SonarPing';
export const CAMP_PARASAUR_SOURCE_SIZE_M = { width: 1.576, length: 4.738, height: 2.976 } as const;
export const CAMP_PARASAUR_SCALE = 0.44;
export const CAMP_DILO_GLB = '/assets/3d/creatures/dilo_v03.glb';
export const CAMP_DILO_SHA256 = '6f411bbf1992c63df400769e026b6c0b1a69bf735f22b8e2c936c76d8f462406';
export const CAMP_DILO_FILE = 'dilo_v03.glb';
export const CAMP_DILO_IDLE = 'Dilo_Idle';
export const CAMP_DILO_WALK = 'Dilo_Walk';
export const CAMP_DILO_SPIT = 'Dilo_Spit';
export const CAMP_DILO_MORPH = 'Frill_Flare';
export const CAMP_DILO_BONES = 38;
export const CAMP_DILO_SOURCE_SIZE_M = { width: 0.843, length: 2.401, height: 1.177 } as const;
export const CAMP_DILO_SCALE = 1.0;
export const CAMP_CARNO_GLB = '/assets/3d/creatures/carno_v03.glb';
export const CAMP_CARNO_SHA256 = 'f4168a9a7f2f4276cb4f2abe8c28cd17f8bfbc0cc35a252e9d49ec4302be72b9';
export const CAMP_CARNO_FILE = 'carno_v03.glb';
export const CAMP_CARNO_IDLE = 'Carno_Idle';
export const CAMP_CARNO_WALK = 'Carno_Walk';
export const CAMP_CARNO_HEADBUTT = 'Carno_Headbutt';
export const CAMP_CARNO_BONES = 30;
export const CAMP_CARNO_SOURCE_SIZE_M = { width: 1.501, length: 4.545, height: 2.592 } as const;
export const CAMP_CARNO_SCALE = 0.54;
export const CAMP_DEFAULT_ROAM_PADDING = 0.22;

const SPECIES_ALIASES: Record<string, string> = {
  stego: 'stego',
  stegosaurus: 'stego',
  stegosaur: 'stego',
  stegasaurus: 'stego',
  raptor: 'raptor',
  velociraptor: 'raptor',
  dodo: 'dodo',
  raphus: 'dodo',
  parasaur: 'parasaur',
  parasaurolophus: 'parasaur',
  dilo: 'dilo',
  dilophosaurus: 'dilo',
  dilophosaur: 'dilo',
  carno: 'carno',
  carnotaurus: 'carno',
  carnotaur: 'carno',
  ankylo: 'ankylo',
  ankylosaurus: 'ankylo',
  rex: 'rex',
  trex: 'rex',
  tyrannosaurus: 'rex',
  tyrannosaurusrex: 'rex',
};

const LOOKS: Record<string, CampCreatureLook> = {
  raptor: {
    species: 'raptor',
    glb: '/assets/3d/creatures/raptor_v02.glb',
    idle: 'Raptor_Idle',
    walk: 'Raptor_Run',
    greet: 'Raptor_PounceSlash',
    scale: 1.08,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#C45A32',
    accent: '#E8C46A',
    belly: '#E8C9A0',
    plan: 'raptor',
  },
  dodo: {
    species: 'dodo',
    glb: '/assets/3d/creatures/dodo_v01_animated.glb',
    idle: 'Dodo_Idle',
    walk: null,
    greet: null,
    scale: 1.18,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#C9B48A',
    accent: '#C47A3A',
    belly: '#D8C49A',
    plan: 'dodo',
  },
  parasaur: {
    species: 'parasaur',
    glb: CAMP_PARASAUR_GLB,
    idle: CAMP_PARASAUR_IDLE,
    walk: CAMP_PARASAUR_WALK,
    greet: CAMP_PARASAUR_SONAR_PING,
    scale: CAMP_PARASAUR_SCALE,
    roamPadding: 1.12,
    body: '#C4843A',
    accent: '#48E5DC',
    belly: '#D8A05A',
    plan: 'parasaur',
  },
  ankylo: {
    species: 'ankylo',
    glb: '/assets/3d/creatures/ankylo_v02.glb',
    idle: 'Ankylo_Idle',
    walk: 'Ankylo_Walk',
    greet: 'Ankylo_TailSlam',
    scale: 0.74,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#6B7340',
    accent: '#8A6A32',
    belly: '#C4A46A',
    plan: 'ankylo',
  },
  dilo: {
    species: 'dilo',
    glb: CAMP_DILO_GLB,
    idle: CAMP_DILO_IDLE,
    walk: CAMP_DILO_WALK,
    greet: CAMP_DILO_SPIT,
    scale: CAMP_DILO_SCALE,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#7A8A3A',
    accent: '#D9A441',
    belly: '#C4B48A',
    plan: 'dilo',
  },
  trike: {
    species: 'trike',
    glb: null,
    idle: null,
    walk: null,
    greet: null,
    scale: 0.92,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#8A6A42',
    accent: '#D8C49A',
    belly: '#C4A46A',
    plan: 'quad',
  },
  ptera: {
    species: 'ptera',
    glb: null,
    idle: null,
    walk: null,
    greet: null,
    scale: 0.9,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#6A7A8A',
    accent: '#E8C46A',
    belly: '#C9D0D6',
    plan: 'flyer',
  },
  stego: {
    species: 'stego',
    glb: CAMP_STEGO_GLB,
    idle: CAMP_STEGO_IDLE,
    walk: CAMP_STEGO_WALK,
    greet: CAMP_STEGO_TAIL_SWIPE,
    scale: CAMP_STEGO_SCALE,
    roamPadding: 1.38,
    body: '#5E6A3A',
    accent: '#C45A32',
    belly: '#C4A46A',
    plan: 'stego',
  },
  carno: {
    species: 'carno',
    glb: CAMP_CARNO_GLB,
    idle: CAMP_CARNO_IDLE,
    walk: CAMP_CARNO_WALK,
    greet: CAMP_CARNO_HEADBUTT,
    scale: CAMP_CARNO_SCALE,
    roamPadding: 1.28,
    body: '#8A3A32',
    accent: '#E8C46A',
    belly: '#C4A090',
    plan: 'carno',
  },
  argent: {
    species: 'argent',
    glb: null,
    idle: null,
    walk: null,
    greet: null,
    scale: 0.9,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#8A8478',
    accent: '#E8C46A',
    belly: '#D8D0C4',
    plan: 'flyer',
  },
  allo: {
    species: 'allo',
    glb: null,
    idle: null,
    walk: null,
    greet: null,
    scale: 0.98,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#6A4A32',
    accent: '#C45A32',
    belly: '#C4A46A',
    plan: 'biped',
  },
  mantis: {
    species: 'mantis',
    glb: null,
    idle: null,
    walk: null,
    greet: null,
    scale: 0.88,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#3A6A48',
    accent: '#7CFFB8',
    belly: '#A8C4A0',
    plan: 'biped',
  },
  rex: {
    species: 'rex',
    glb: CAMP_REX_GLB,
    idle: CAMP_REX_IDLE,
    walk: CAMP_REX_WALK,
    greet: CAMP_REX_ROAR_BITE,
    scale: CAMP_REX_SCALE,
    roamPadding: 1.72,
    body: '#5A4030',
    accent: '#E08A2E',
    belly: '#C4A46A',
    plan: 'rex',
  },
  spino: {
    species: 'spino',
    glb: null,
    idle: null,
    walk: null,
    greet: null,
    scale: 1.0,
    roamPadding: CAMP_DEFAULT_ROAM_PADDING,
    body: '#3A5A62',
    accent: '#48E5DC',
    belly: '#A8C4C0',
    plan: 'quad',
  },
};

const FALLBACK: CampCreatureLook = {
  species: 'unknown',
  glb: null,
  idle: null,
  walk: null,
  greet: null,
  scale: 0.92,
  roamPadding: CAMP_DEFAULT_ROAM_PADDING,
  body: '#8A6A42',
  accent: '#E8C46A',
  belly: '#C4A46A',
  plan: 'quad',
};

export function resolveCampSpecies(species: string): string {
  const key = species.trim().toLowerCase().replace(/[\s_-]+/g, '');
  return SPECIES_ALIASES[key] ?? key;
}

export function campCreatureLook(species: string): CampCreatureLook {
  const resolved = resolveCampSpecies(species);
  return LOOKS[resolved] ?? { ...FALLBACK, species: resolved };
}

export function campActorPadding(species: string): number {
  return campCreatureLook(species).roamPadding;
}

export const CAMP_GLB_SPECIES = ['raptor', 'dodo', 'parasaur', 'ankylo', 'stego', 'rex', 'dilo', 'carno'] as const;
