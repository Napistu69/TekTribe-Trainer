export interface CampCreatureLook {
  species: string;
  glb: string | null;
  idle: string | null;
  walk: string | null;
  greet: string | null;
  scale: number;
  roamPadding: number;
  yawOffset: number;
  hoverY: number;
  body: string;
  accent: string;
  belly: string;
  plan:
    | 'biped'
    | 'quad'
    | 'flyer'
    | 'dodo'
    | 'raptor'
    | 'parasaur'
    | 'ankylo'
    | 'stego'
    | 'rex'
    | 'dilo'
    | 'carno'
    | 'trike'
    | 'ptera'
    | 'mantis'
    | 'allo'
    | 'argent'
    | 'spino';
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
export const CAMP_TRIKE_GLB = '/assets/3d/creatures/trike_v02.glb';
export const CAMP_TRIKE_SHA256 = '0a18916439da23951aae5db80e2edc79af0715e6852f7a573cd99c4865ea56d9';
export const CAMP_TRIKE_FILE = 'trike_v02.glb';
export const CAMP_TRIKE_IDLE = 'Trike_Idle';
export const CAMP_TRIKE_WALK = 'Trike_Walk';
export const CAMP_TRIKE_HORN_CHARGE = 'Trike_HornCharge';
export const CAMP_TRIKE_BONES = 29;
export const CAMP_TRIKE_SOURCE_SIZE_M = { width: 2.138, length: 5.806, height: 2.973 } as const;
export const CAMP_TRIKE_SCALE = 0.45;
export const CAMP_PTERA_GLB = '/assets/3d/creatures/ptera_v02.glb';
export const CAMP_PTERA_SHA256 = 'a5d6b6857ef06a1b92f43e2a382750e49abcf113f53ecf6698bde871914fed21';
export const CAMP_PTERA_FILE = 'ptera_v02.glb';
export const CAMP_PTERA_IDLE = 'Ptera_Idle';
export const CAMP_PTERA_FLY = 'Ptera_Fly';
export const CAMP_PTERA_BARREL_ROLL = 'Ptera_BarrelRoll';
export const CAMP_PTERA_BONES = 28;
export const CAMP_PTERA_SOURCE_SIZE_M = { width: 4.997, length: 3.31, height: 3.954 } as const;
export const CAMP_PTERA_SCALE = 0.42;
export const CAMP_PTERA_HOVER_Y = 0.62;
export const CAMP_MANTIS_GLB = '/assets/3d/creatures/mantis_v02.glb';
export const CAMP_MANTIS_SHA256 = '6634a19c48d660f916938b67c8b58bc92e5c2e07cd225224e23304958066ff48';
export const CAMP_MANTIS_FILE = 'mantis_v02.glb';
export const CAMP_MANTIS_IDLE = 'Mantis_Idle';
export const CAMP_MANTIS_WALK = 'Mantis_Walk';
export const CAMP_MANTIS_SCYTHE_LEAP = 'Mantis_ScytheLeap';
export const CAMP_MANTIS_BONES = 32;
export const CAMP_MANTIS_SOURCE_SIZE_M = { width: 2.526, length: 3.2, height: 2.552 } as const;
export const CAMP_MANTIS_SCALE = 0.52;
export const CAMP_ALLO_GLB = '/assets/3d/creatures/allo_v02.glb';
export const CAMP_ALLO_SHA256 = 'c1398633af97c4efa4f24884e9e855f03c40d16b6da86f39cdc4cacb7e69be04';
export const CAMP_ALLO_FILE = 'allo_v02.glb';
export const CAMP_ALLO_IDLE = 'Allo_Idle';
export const CAMP_ALLO_WALK = 'Allo_Walk';
export const CAMP_ALLO_BITE_SLASH = 'Allo_BiteSlash';
export const CAMP_ALLO_BONES = 29;
export const CAMP_ALLO_SOURCE_SIZE_M = { width: 2.301, length: 8.501, height: 3.314 } as const;
export const CAMP_ALLO_SCALE = 0.41;
export const CAMP_ARGENT_GLB = '/assets/3d/creatures/argent_v03.glb';
export const CAMP_ARGENT_SHA256 = 'fda667d804ebf5c6597c1d7a6f4810844ad2c60bfdbf6acbb52041aef4b4000d';
export const CAMP_ARGENT_FILE = 'argent_v03.glb';
export const CAMP_ARGENT_IDLE = 'Argent_Idle';
export const CAMP_ARGENT_FLY = 'Argent_Fly';
export const CAMP_ARGENT_DIVE_SWOOP = 'Argent_DiveSwoop';
export const CAMP_ARGENT_BONES = 28;
export const CAMP_ARGENT_SOURCE_SIZE_M = { width: 5.822, length: 4.014, height: 3.766 } as const;
export const CAMP_ARGENT_SCALE = 0.38;
export const CAMP_ARGENT_HOVER_Y = 0.88;
export const CAMP_SPINO_GLB = '/assets/3d/creatures/spino_v03.glb';
export const CAMP_SPINO_SHA256 = '5042ac72beff23214d7963e9814468a9fe666e0ba231ffea2f5525a8798b5314';
export const CAMP_SPINO_FILE = 'spino_v03.glb';
export const CAMP_SPINO_IDLE = 'Spino_Idle';
export const CAMP_SPINO_WALK = 'Spino_Walk';
export const CAMP_SPINO_SNAP_BITE = 'Spino_SnapBite';
export const CAMP_SPINO_BONES = 34;
export const CAMP_SPINO_SOURCE_SIZE_M = { width: 3.357, length: 8.448, height: 4.214 } as const;
export const CAMP_SPINO_SCALE = 0.36;
export const CAMP_SPINO_YAW_OFFSET = Math.PI;
export const CAMP_DEFAULT_ROAM_PADDING = 0.22;
export const CAMP_GROUNDED_HOVER_Y = 0;
export const CAMP_FORWARD_YAW = 0;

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
  trike: 'trike',
  triceratops: 'trike',
  ptera: 'ptera',
  pteranodon: 'ptera',
  mantis: 'mantis',
  allo: 'allo',
  allosaurus: 'allo',
  argent: 'argent',
  argentavis: 'argent',
  spino: 'spino',
  spinosaurus: 'spino',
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
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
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
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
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
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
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
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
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
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
    body: '#7A8A3A',
    accent: '#D9A441',
    belly: '#C4B48A',
    plan: 'dilo',
  },
  trike: {
    species: 'trike',
    glb: CAMP_TRIKE_GLB,
    idle: CAMP_TRIKE_IDLE,
    walk: CAMP_TRIKE_WALK,
    greet: CAMP_TRIKE_HORN_CHARGE,
    scale: CAMP_TRIKE_SCALE,
    roamPadding: 1.32,
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
    body: '#8A6A42',
    accent: '#D8C49A',
    belly: '#C4A46A',
    plan: 'trike',
  },
  ptera: {
    species: 'ptera',
    glb: CAMP_PTERA_GLB,
    idle: CAMP_PTERA_IDLE,
    walk: CAMP_PTERA_FLY,
    greet: CAMP_PTERA_BARREL_ROLL,
    scale: CAMP_PTERA_SCALE,
    roamPadding: 1.05,
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_PTERA_HOVER_Y,
    body: '#6A7A8A',
    accent: '#E8C46A',
    belly: '#C9D0D6',
    plan: 'ptera',
  },
  stego: {
    species: 'stego',
    glb: CAMP_STEGO_GLB,
    idle: CAMP_STEGO_IDLE,
    walk: CAMP_STEGO_WALK,
    greet: CAMP_STEGO_TAIL_SWIPE,
    scale: CAMP_STEGO_SCALE,
    roamPadding: 1.38,
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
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
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
    body: '#8A3A32',
    accent: '#E8C46A',
    belly: '#C4A090',
    plan: 'carno',
  },
  argent: {
    species: 'argent',
    glb: CAMP_ARGENT_GLB,
    idle: CAMP_ARGENT_IDLE,
    walk: CAMP_ARGENT_FLY,
    greet: CAMP_ARGENT_DIVE_SWOOP,
    scale: CAMP_ARGENT_SCALE,
    roamPadding: 1.12,
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_ARGENT_HOVER_Y,
    body: '#8A8478',
    accent: '#E8C46A',
    belly: '#D8D0C4',
    plan: 'argent',
  },
  allo: {
    species: 'allo',
    glb: CAMP_ALLO_GLB,
    idle: CAMP_ALLO_IDLE,
    walk: CAMP_ALLO_WALK,
    greet: CAMP_ALLO_BITE_SLASH,
    scale: CAMP_ALLO_SCALE,
    roamPadding: 1.62,
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
    body: '#6A4A32',
    accent: '#C45A32',
    belly: '#C4A46A',
    plan: 'allo',
  },
  mantis: {
    species: 'mantis',
    glb: CAMP_MANTIS_GLB,
    idle: CAMP_MANTIS_IDLE,
    walk: CAMP_MANTIS_WALK,
    greet: CAMP_MANTIS_SCYTHE_LEAP,
    scale: CAMP_MANTIS_SCALE,
    roamPadding: 0.72,
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
    body: '#3A6A48',
    accent: '#7CFFB8',
    belly: '#A8C4A0',
    plan: 'mantis',
  },
  rex: {
    species: 'rex',
    glb: CAMP_REX_GLB,
    idle: CAMP_REX_IDLE,
    walk: CAMP_REX_WALK,
    greet: CAMP_REX_ROAR_BITE,
    scale: CAMP_REX_SCALE,
    roamPadding: 1.72,
    yawOffset: CAMP_FORWARD_YAW,
    hoverY: CAMP_GROUNDED_HOVER_Y,
    body: '#5A4030',
    accent: '#E08A2E',
    belly: '#C4A46A',
    plan: 'rex',
  },
  spino: {
    species: 'spino',
    glb: CAMP_SPINO_GLB,
    idle: CAMP_SPINO_IDLE,
    walk: CAMP_SPINO_WALK,
    greet: CAMP_SPINO_SNAP_BITE,
    scale: CAMP_SPINO_SCALE,
    roamPadding: 1.48,
    yawOffset: CAMP_SPINO_YAW_OFFSET,
    hoverY: CAMP_GROUNDED_HOVER_Y,
    body: '#3A5A62',
    accent: '#48E5DC',
    belly: '#A8C4C0',
    plan: 'spino',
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
  yawOffset: CAMP_FORWARD_YAW,
  hoverY: CAMP_GROUNDED_HOVER_Y,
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

export const CAMP_GLB_SPECIES = [
  'raptor',
  'dodo',
  'parasaur',
  'ankylo',
  'stego',
  'rex',
  'dilo',
  'carno',
  'trike',
  'ptera',
  'mantis',
  'allo',
  'argent',
  'spino',
] as const;
