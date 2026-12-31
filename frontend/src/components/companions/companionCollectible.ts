export const COLOR_REGION_IDS = ['R0', 'R1', 'R2', 'R3', 'R4', 'R5'] as const;

export type ColorRegionId = (typeof COLOR_REGION_IDS)[number];

export const FIELD_COMPANION_SPECIES = [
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

export type FieldCompanionSpecies = (typeof FIELD_COMPANION_SPECIES)[number];

export const PROVENANCE_LABEL = 'Sanctuary Edition · Off-Chain (Chain-Ready)';

export const COMPANION_IMAGES: Record<string, string> = {
  parasaur: '/assets/Creatures/parasaur_character.png',
  dilo: '/assets/Creatures/dilo_character.png',
  dodo: '/assets/Creatures/dodo_character.png',
  trike: '/assets/Creatures/trike_character.png',
  ptera: '/assets/Creatures/ptera_character.png',
  raptor: '/assets/Creatures/raptor_character.png',
  stego: '/assets/Creatures/stego_character.png',
  carno: '/assets/Creatures/carno_character.png',
  ankylo: '/assets/Creatures/ankylo_character.png',
  argent: '/assets/Creatures/argent_character.png',
  allo: '/assets/Creatures/allo_character.png',
  mantis: '/assets/Creatures/mantis_character.png',
  rex: '/assets/Creatures/rex_character.png',
  spino: '/assets/Creatures/spino_character.png',
};

export const SPECIES_GEAR: Record<string, { id: string; label: string }> = {
  dodo: { id: 'gear_dodo_satchel', label: 'Forage Satchel' },
  parasaur: { id: 'gear_parasaur_collar', label: 'Parasaur Collar' },
  ankylo: { id: 'gear_ankylo_harness', label: 'Reinforced Harness' },
};

export interface ColorRegion {
  name: string;
  color_id: number | null;
  color_name: string | null;
  hex: string | null;
}

export interface CollectibleCompanion {
  uuid: string;
  species: string;
  name?: string | null;
  life_stage: string;
  display_life_stage?: string;
  rarity: string;
  diet?: string;
  imprint_level: number;
  is_locked?: boolean;
  current_state?: string;
  origin_type?: string;
  origin_metadata?: Record<string, unknown>;
  biological_sex?: string;
  sex?: string;
  gender?: string;
  maturation_progress?: number;
  base_stats?: Record<string, number>;
  mutated_stats?: Record<string, number>;
  color_regions?: Record<string, ColorRegion>;
  care_state?: {
    hunger: number;
    energy: number;
    morale: number;
    cleanliness: number;
  };
  personality_type?: string;
  personality_traits?: string[];
  generation?: number;
  parent_a_uuid?: string | null;
  parent_b_uuid?: string | null;
  creation_timestamp?: string;
  xp?: number;
  experience?: number;
}

export type CollectibleRarityKey =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'ascendant'
  | 'mythic';

export interface CollectibleRarityLook {
  key: CollectibleRarityKey;
  label: string;
  frame: string;
  metal: string;
  glow: string;
  ink: string;
}

export interface ColorSwatch {
  id: ColorRegionId;
  name: string;
  colorName: string | null;
  hex: string;
  unused: boolean;
  tooltip: string;
}

export interface InspectModalState {
  open: boolean;
  uuid: string | null;
}

export type InspectModalEvent =
  | { type: 'open'; uuid: string }
  | { type: 'close' }
  | { type: 'escape' }
  | { type: 'backdrop' };

const RARITY_LOOKS: Record<CollectibleRarityKey, CollectibleRarityLook> = {
  common: {
    key: 'common',
    label: 'Common',
    frame: '#C8C2B4',
    metal: 'linear-gradient(145deg, #F4F1EA 0%, #B7B1A4 42%, #8E887C 100%)',
    glow: 'rgba(232, 228, 218, 0.42)',
    ink: '#F4F1EA',
  },
  uncommon: {
    key: 'uncommon',
    label: 'Uncommon',
    frame: '#3DDC6A',
    metal: 'linear-gradient(145deg, #C8FFD4 0%, #2FBF62 46%, #147A38 100%)',
    glow: 'rgba(61, 220, 106, 0.48)',
    ink: '#D8FFE4',
  },
  rare: {
    key: 'rare',
    label: 'Rare',
    frame: '#3D8BFF',
    metal: 'linear-gradient(145deg, #D7E8FF 0%, #3D8BFF 44%, #1547B8 100%)',
    glow: 'rgba(61, 139, 255, 0.58)',
    ink: '#D7E8FF',
  },
  epic: {
    key: 'epic',
    label: 'Epic',
    frame: '#E23CFF',
    metal: 'linear-gradient(145deg, #FFD0FF 0%, #E23CFF 42%, #8A149C 100%)',
    glow: 'rgba(226, 60, 255, 0.58)',
    ink: '#FFD4FF',
  },
  legendary: {
    key: 'legendary',
    label: 'Legendary',
    frame: '#F0C14A',
    metal: 'linear-gradient(145deg, #FFF1B8 0%, #F0C14A 40%, #A67C12 100%)',
    glow: 'rgba(240, 193, 74, 0.58)',
    ink: '#FFE9A0',
  },
  ascendant: {
    key: 'ascendant',
    label: 'Ascendant',
    frame: '#1FB5A8',
    metal: 'linear-gradient(145deg, #B8FFF6 0%, #1FB5A8 44%, #0C6E68 100%)',
    glow: 'rgba(31, 181, 168, 0.52)',
    ink: '#C8FFF8',
  },
  mythic: {
    key: 'mythic',
    label: 'Mythic',
    frame: '#E5573B',
    metal: 'linear-gradient(145deg, #FFC2B4 0%, #E5573B 42%, #8A2414 100%)',
    glow: 'rgba(229, 87, 59, 0.55)',
    ink: '#FFD0C6',
  },
};

const COLOR_ID_HEX: Record<number, string> = {
  8: '#D3D3D3', 14: '#4A4A4A', 17: '#A0A0A0', 21: '#FFB6C1',
  22: '#C0C0C0', 23: '#C5D5A1', 24: '#5A5A5A', 30: '#D8BFD8',
  31: '#6A6A6A', 32: '#D2B48C', 33: '#8B4513', 34: '#654321',
  35: '#3D2B1F', 36: '#808080', 37: '#F5F5DC', 38: '#FFDAB9',
  39: '#DEB887', 40: '#A9A9A9', 41: '#696969', 42: '#A0522D',
  43: '#CD853F', 49: '#DDA0DD', 51: '#B0B0B0', 52: '#909090',
  56: '#4A3C28', 62: '#5A5A5A', 63: '#888888', 64: '#AAAAAA',
  65: '#787878', 71: '#8B1A1A', 74: '#FF8C00', 75: '#FF7F50',
  76: '#FF6347', 77: '#5C4033', 78: '#4A3728', 80: '#BEBEBE',
  81: '#9E9E9E', 82: '#8A8A8A', 96: '#3C3C3C', 97: '#4F4F4F',
  98: '#5C5C5C', 99: '#696969', 100: '#FFFAF0',
};

const SPECIES_REGION_FALLBACKS: Record<string, Record<ColorRegionId, { name: string; color_id: number | null; color_name: string | null }>> = {
  parasaur: {
    R0: { name: 'Body', color_id: 33, color_name: 'Medium Brown' },
    R1: { name: 'Frill Edge', color_id: 37, color_name: 'Pale Beige' },
    R2: { name: 'Crest', color_id: 30, color_name: 'Light Purple' },
    R3: { name: 'Beak and Frill', color_id: 41, color_name: 'Dark Grey' },
    R4: { name: 'Patterning', color_id: 71, color_name: 'Dark Red-Brown' },
    R5: { name: 'Belly', color_id: 77, color_name: 'Dark Brown' },
  },
  dilo: {
    R0: { name: 'Body', color_id: 34, color_name: 'Dark Brown' },
    R1: { name: 'Spike Tips', color_id: 21, color_name: 'Pale Pink' },
    R2: { name: 'Spine and Spike Base', color_id: 42, color_name: 'Medium Brown' },
    R3: { name: 'Back and Face', color_id: 43, color_name: 'Light Brown' },
    R4: { name: 'Frill, Crest and Belly', color_id: 49, color_name: 'Light Purple' },
    R5: { name: 'Legs and Arms', color_id: 76, color_name: 'Orange' },
  },
  dodo: {
    R0: { name: 'Body', color_id: 33, color_name: 'Medium Brown' },
    R1: { name: 'Beak', color_id: 32, color_name: 'Light Tan' },
    R2: { name: 'Forehead, Neck and Feet', color_id: 41, color_name: 'Dark Grey' },
    R3: { name: 'Face', color_id: 37, color_name: 'Pale Beige' },
    R4: { name: 'Head', color_id: 30, color_name: 'Light Purple' },
    R5: { name: 'Wings and Patterning', color_id: 77, color_name: 'Dark Brown' },
  },
  trike: {
    R0: { name: 'Main Body', color_id: 35, color_name: 'Very Dark Brown' },
    R1: { name: 'unused', color_id: null, color_name: null },
    R2: { name: 'Scale Edges', color_id: 43, color_name: 'Light Brown' },
    R3: { name: 'Top', color_id: 40, color_name: 'Medium Grey' },
    R4: { name: 'Back', color_id: 41, color_name: 'Dark Grey' },
    R5: { name: 'Belly', color_id: 74, color_name: 'Orange' },
  },
  ptera: {
    R0: { name: 'Patterning', color_id: 40, color_name: 'Medium Grey' },
    R1: { name: 'Face, Crest and Hands', color_id: 37, color_name: 'Pale Beige' },
    R2: { name: 'Inner Crest', color_id: 30, color_name: 'Light Purple' },
    R3: { name: 'Wing Base', color_id: 41, color_name: 'Dark Grey' },
    R4: { name: 'Wing Membrane', color_id: 71, color_name: 'Dark Red-Brown' },
    R5: { name: 'Body', color_id: 33, color_name: 'Medium Brown' },
  },
  raptor: {
    R0: { name: 'Body Accent', color_id: 33, color_name: 'Medium Brown' },
    R1: { name: 'Feather Tips', color_id: 21, color_name: 'Pale Pink' },
    R2: { name: 'unused', color_id: null, color_name: null },
    R3: { name: 'Body and Feathers', color_id: 42, color_name: 'Medium Brown' },
    R4: { name: 'Spine', color_id: 49, color_name: 'Light Purple' },
    R5: { name: 'Belly', color_id: 76, color_name: 'Orange' },
  },
  stego: {
    R0: { name: 'Body', color_id: 34, color_name: 'Dark Brown' },
    R1: { name: 'Plate/Spike Base', color_id: 40, color_name: 'Medium Grey' },
    R2: { name: 'Back', color_id: 41, color_name: 'Dark Grey' },
    R3: { name: 'Spine', color_id: 43, color_name: 'Light Brown' },
    R4: { name: 'Plate Edge and Spike Tips', color_id: 74, color_name: 'Orange' },
    R5: { name: 'Belly', color_id: 77, color_name: 'Dark Brown' },
  },
  carno: {
    R0: { name: 'Body', color_id: 35, color_name: 'Very Dark Brown' },
    R1: { name: 'unused', color_id: null, color_name: null },
    R2: { name: 'unused', color_id: null, color_name: null },
    R3: { name: 'Horns', color_id: 38, color_name: 'Light Pinkish Beige' },
    R4: { name: 'Patterning', color_id: 43, color_name: 'Light Brown' },
    R5: { name: 'Belly', color_id: 71, color_name: 'Dark Red-Brown' },
  },
  ankylo: {
    R0: { name: 'Shell and Plates', color_id: 41, color_name: 'Dark Grey' },
    R1: { name: 'unused', color_id: null, color_name: null },
    R2: { name: 'unused', color_id: null, color_name: null },
    R3: { name: 'Spikes and Claws', color_id: 40, color_name: 'Medium Grey' },
    R4: { name: 'Shell Patterning', color_id: 36, color_name: 'Light Grey' },
    R5: { name: 'Underside', color_id: 77, color_name: 'Dark Brown' },
  },
  argent: {
    R0: { name: 'Body', color_id: 40, color_name: 'Medium Grey' },
    R1: { name: 'Wing Tips', color_id: 37, color_name: 'Pale Beige' },
    R2: { name: 'Legs', color_id: 41, color_name: 'Dark Grey' },
    R3: { name: 'unused', color_id: null, color_name: null },
    R4: { name: 'Head Feathers', color_id: 30, color_name: 'Light Purple' },
    R5: { name: 'Underside', color_id: 76, color_name: 'Orange' },
  },
  allo: {
    R0: { name: 'Body', color_id: 34, color_name: 'Dark Brown' },
    R1: { name: 'unused', color_id: null, color_name: null },
    R2: { name: 'unused', color_id: null, color_name: null },
    R3: { name: 'unused', color_id: null, color_name: null },
    R4: { name: 'Spine', color_id: 49, color_name: 'Light Purple' },
    R5: { name: 'Belly', color_id: 71, color_name: 'Dark Red-Brown' },
  },
  mantis: {
    R0: { name: 'Body', color_id: 33, color_name: 'Medium Brown' },
    R1: { name: 'unused', color_id: null, color_name: null },
    R2: { name: 'unused', color_id: null, color_name: null },
    R3: { name: 'unused', color_id: null, color_name: null },
    R4: { name: 'Top', color_id: 40, color_name: 'Medium Grey' },
    R5: { name: 'Underside', color_id: 74, color_name: 'Orange' },
  },
  rex: {
    R0: { name: 'Body', color_id: 35, color_name: 'Very Dark Brown' },
    R1: { name: 'unused', color_id: null, color_name: null },
    R2: { name: 'unused', color_id: null, color_name: null },
    R3: { name: 'Spine', color_id: 43, color_name: 'Light Brown' },
    R4: { name: 'Back', color_id: 41, color_name: 'Dark Grey' },
    R5: { name: 'Belly', color_id: 77, color_name: 'Dark Brown' },
  },
  spino: {
    R0: { name: 'Body', color_id: 34, color_name: 'Dark Brown' },
    R1: { name: 'unused', color_id: null, color_name: null },
    R2: { name: 'unused', color_id: null, color_name: null },
    R3: { name: 'Sail Edge', color_id: 41, color_name: 'Dark Grey' },
    R4: { name: 'Face, Tail, Inner Sail, and Frill', color_id: 49, color_name: 'Light Purple' },
    R5: { name: 'Belly', color_id: 76, color_name: 'Orange' },
  },
};

const DEFAULT_REGION_FALLBACK: Record<ColorRegionId, { name: string; color_id: number | null; color_name: string | null }> = {
  R0: { name: 'Body', color_id: 36, color_name: 'Light Grey' },
  R1: { name: 'Face', color_id: 36, color_name: 'Light Grey' },
  R2: { name: 'Accent', color_id: 36, color_name: 'Light Grey' },
  R3: { name: 'Markings', color_id: 36, color_name: 'Light Grey' },
  R4: { name: 'Pattern', color_id: 36, color_name: 'Light Grey' },
  R5: { name: 'Belly', color_id: 36, color_name: 'Light Grey' },
};

export function titleCase(value: string): string {
  return value
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function companionDisplayName(companion: CollectibleCompanion): string {
  if (companion.name && companion.name.trim()) return companion.name.trim();
  return titleCase(companion.species || 'Companion');
}

export function companionImage(species: string): string {
  return COMPANION_IMAGES[species] || COMPANION_IMAGES.raptor;
}

export function isFieldCompanionSpecies(species: string): species is FieldCompanionSpecies {
  const key = species.trim().toLowerCase().replace(/[\s_-]+/g, '');
  const aliases: Record<string, FieldCompanionSpecies> = {
    dodo: 'dodo',
    raphus: 'dodo',
    parasaur: 'parasaur',
    parasaurolophus: 'parasaur',
    ankylo: 'ankylo',
    ankylosaurus: 'ankylo',
    raptor: 'raptor',
    velociraptor: 'raptor',
    dilo: 'dilo',
    dilophosaurus: 'dilo',
    trike: 'trike',
    triceratops: 'trike',
    stego: 'stego',
    stegosaurus: 'stego',
    carno: 'carno',
    carnotaurus: 'carno',
    rex: 'rex',
    trex: 'rex',
    tyrannosaurus: 'rex',
    tyrannosaurusrex: 'rex',
    spino: 'spino',
    spinosaurus: 'spino',
    allo: 'allo',
    allosaurus: 'allo',
    mantis: 'mantis',
    ptera: 'ptera',
    pteranodon: 'ptera',
    argent: 'argent',
    argentavis: 'argent',
  };
  return Boolean(aliases[key]);
}

export function companionLevel(companion: CollectibleCompanion): number {
  const imprint = Number(companion.imprint_level);
  if (!Number.isFinite(imprint)) return 1;
  return Math.max(1, Math.round(imprint));
}

export function companionStage(companion: CollectibleCompanion): string {
  return titleCase(companion.display_life_stage || companion.life_stage || 'unknown');
}

function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function formatEditionSerial(
  id: string | number | null | undefined,
  rosterIndex?: number,
): string {
  if (typeof id === 'number' && Number.isFinite(id)) {
    const serial = Math.max(1, Math.floor(Math.abs(id)));
    return `#${String(serial).padStart(4, '0')}`;
  }

  const raw = typeof id === 'string' ? id.trim() : '';
  if (/^\d+$/.test(raw)) {
    const serial = Math.max(1, Number(raw));
    return `#${String(serial).padStart(4, '0')}`;
  }

  if (raw) {
    const serial = (fnv1a(raw) % 9999) + 1;
    return `#${String(serial).padStart(4, '0')}`;
  }

  const fallback = Math.max(1, (rosterIndex ?? 0) + 1);
  return `#${String(fallback).padStart(4, '0')}`;
}

export function resolveCollectibleRarity(
  rarity?: string | null,
  stage?: string | null,
): CollectibleRarityLook {
  const key = (rarity || '').trim().toLowerCase();
  if (key in RARITY_LOOKS) {
    return RARITY_LOOKS[key as CollectibleRarityKey];
  }

  const stageKey = (stage || '').trim().toLowerCase();
  if (stageKey === 'adult') return RARITY_LOOKS.uncommon;
  if (stageKey === 'adolescent') return RARITY_LOOKS.uncommon;
  return RARITY_LOOKS.common;
}

function hexFromColorId(colorId: number | null | undefined): string | null {
  if (colorId == null) return null;
  return COLOR_ID_HEX[colorId] || '#808080';
}

function fallbackRegion(species: string, id: ColorRegionId) {
  return SPECIES_REGION_FALLBACKS[species]?.[id] || DEFAULT_REGION_FALLBACK[id];
}

export function colorRegionSwatches(companion: CollectibleCompanion): ColorSwatch[] {
  const regions = companion.color_regions || {};
  return COLOR_REGION_IDS.map((id) => {
    const live = regions[id] || regions[id.toLowerCase()];
    const fallback = fallbackRegion(companion.species, id);
    const unused = live
      ? live.color_id == null && !live.hex
      : fallback.color_id == null;
    const name = live?.name || fallback.name;
    const colorName = live?.color_name || fallback.color_name;
    const hex = live?.hex || hexFromColorId(live?.color_id) || hexFromColorId(fallback.color_id) || '#808080';
    const tooltip = unused
      ? `${id} ${name || 'unused'}`
      : `${id} ${name}${colorName ? ` · ${colorName}` : ''}`;
    return {
      id,
      name,
      colorName,
      hex: unused ? '#3A342C' : hex,
      unused,
      tooltip,
    };
  });
}

export function equippedGearLabel(species: string, equippedGear: string[] | undefined): string | null {
  const gear = SPECIES_GEAR[species];
  if (!gear) return null;
  return equippedGear?.includes(gear.id) ? gear.label : null;
}

export function carePercent(value: number | undefined): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return 0;
  return Math.round(Math.max(0, Math.min(1, value)) * 100);
}

export function companionStatEntries(companion: CollectibleCompanion): Array<[string, number]> {
  const source = companion.mutated_stats && Object.keys(companion.mutated_stats).length > 0
    ? companion.mutated_stats
    : companion.base_stats || {};
  return Object.entries(source).filter((entry): entry is [string, number] => typeof entry[1] === 'number');
}

export function lineageLabel(companion: CollectibleCompanion): string {
  const generation = companion.generation && companion.generation > 0 ? companion.generation : 1;
  if (companion.parent_a_uuid || companion.parent_b_uuid) {
    return `Generation ${generation} · Bred lineage`;
  }
  const origin = companion.origin_type ? titleCase(companion.origin_type) : 'Sanctuary hatch';
  return `Generation ${generation} · ${origin}`;
}

export function reduceInspectModal(
  state: InspectModalState,
  event: InspectModalEvent,
): InspectModalState {
  switch (event.type) {
    case 'open':
      return { open: true, uuid: event.uuid };
    case 'close':
    case 'escape':
    case 'backdrop':
      return { open: false, uuid: null };
    default:
      return state;
  }
}

export const CLOSED_INSPECT_MODAL: InspectModalState = { open: false, uuid: null };
