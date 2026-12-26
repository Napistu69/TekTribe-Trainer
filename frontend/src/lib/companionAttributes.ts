import {
  COLOR_REGION_IDS,
  colorRegionSwatches,
  companionDisplayName,
  formatEditionSerial,
  resolveCollectibleRarity,
  titleCase,
  type CollectibleCompanion,
} from '../components/companions/companionCollectible';

export const NFT_EDITION = 'Sanctuary Edition · Off-Chain (Chain-Ready)';

export const COMPANION_MAX_LEVEL = 100;

export const CORE_ATTRIBUTE_KEYS = [
  'health',
  'stamina',
  'oxygen',
  'food',
  'water',
  'weight',
  'melee_damage',
  'movement_speed',
  'fortitude',
  'crafting_skill',
  'torpidity',
] as const;

export const CHARGE_ATTRIBUTE_KEYS = [
  'charge_capacity',
  'charge_regeneration',
  'charge_emission_range',
] as const;

export const MECHANICAL_ATTRIBUTE_KEYS = ['energy'] as const;

export type CoreAttributeKey = (typeof CORE_ATTRIBUTE_KEYS)[number];
export type ChargeAttributeKey = (typeof CHARGE_ATTRIBUTE_KEYS)[number];
export type MechanicalAttributeKey = (typeof MECHANICAL_ATTRIBUTE_KEYS)[number];
export type CompanionAttributeKey = CoreAttributeKey | ChargeAttributeKey | MechanicalAttributeKey;

export type AttributeDisplayType = 'number' | 'boost_percentage';

export interface CompanionAttributeDef {
  key: CompanionAttributeKey;
  traitType: string;
  displayType: AttributeDisplayType;
  unit: '' | '%';
  aliases: string[];
}

export interface ResolvedCompanionAttribute {
  key: CompanionAttributeKey;
  traitType: string;
  value: number;
  displayType: AttributeDisplayType;
  unit: '' | '%';
  formatted: string;
}

export interface CompanionProgression {
  level: number;
  experience: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  xpProgress: number;
  imprintPercent: number;
  maturityPercent: number;
}

export interface ResolvedCompanionSheet {
  attributes: ResolvedCompanionAttribute[];
  progression: CompanionProgression;
  charge: boolean;
  mechanical: boolean;
}

export interface NftMetadataAttribute {
  trait_type: string;
  value: number | string;
  display_type?: AttributeDisplayType;
}

export type CompanionSex = 'Male' | 'Female';

export interface CompanionNftMetadata {
  name: string;
  description: string;
  edition: string;
  properties: {
    uuid: string;
    serial: string;
    species: string;
    rarity: string;
    sex: CompanionSex;
    level: number;
    generation: number;
    color_regions: Record<string, string>;
  };
  attributes: NftMetadataAttribute[];
}

export const ATTRIBUTE_DEFS: Record<CompanionAttributeKey, CompanionAttributeDef> = {
  health: { key: 'health', traitType: 'Health', displayType: 'number', unit: '', aliases: ['health', 'hp', 'hitpoints', 'hit_points'] },
  stamina: { key: 'stamina', traitType: 'Stamina', displayType: 'number', unit: '', aliases: ['stamina', 'stam'] },
  oxygen: { key: 'oxygen', traitType: 'Oxygen', displayType: 'number', unit: '', aliases: ['oxygen', 'o2', 'breath'] },
  food: { key: 'food', traitType: 'Food', displayType: 'number', unit: '', aliases: ['food', 'hunger'] },
  water: { key: 'water', traitType: 'Water', displayType: 'number', unit: '', aliases: ['water', 'hydration', 'thirst'] },
  weight: { key: 'weight', traitType: 'Weight', displayType: 'number', unit: '', aliases: ['weight', 'carry_weight', 'carry'] },
  melee_damage: {
    key: 'melee_damage',
    traitType: 'Melee Damage',
    displayType: 'boost_percentage',
    unit: '%',
    aliases: ['melee_damage', 'melee', 'attack'],
  },
  movement_speed: {
    key: 'movement_speed',
    traitType: 'Movement Speed',
    displayType: 'boost_percentage',
    unit: '%',
    aliases: ['movement_speed', 'speed', 'move_speed'],
  },
  fortitude: { key: 'fortitude', traitType: 'Fortitude', displayType: 'number', unit: '', aliases: ['fortitude', 'fort'] },
  crafting_skill: {
    key: 'crafting_skill',
    traitType: 'Crafting Skill',
    displayType: 'boost_percentage',
    unit: '%',
    aliases: ['crafting_skill', 'crafting', 'craft'],
  },
  torpidity: { key: 'torpidity', traitType: 'Torpidity', displayType: 'number', unit: '', aliases: ['torpidity', 'torpor', 'torp'] },
  charge_capacity: {
    key: 'charge_capacity',
    traitType: 'Charge Capacity',
    displayType: 'number',
    unit: '',
    aliases: ['charge_capacity', 'charge'],
  },
  charge_regeneration: {
    key: 'charge_regeneration',
    traitType: 'Charge Regeneration',
    displayType: 'number',
    unit: '',
    aliases: ['charge_regeneration', 'charge_regen'],
  },
  charge_emission_range: {
    key: 'charge_emission_range',
    traitType: 'Charge Emission Range',
    displayType: 'number',
    unit: '',
    aliases: ['charge_emission_range', 'charge_range', 'emission_range'],
  },
  energy: { key: 'energy', traitType: 'Energy', displayType: 'number', unit: '', aliases: ['energy', 'element', 'power_energy'] },
};

const CHARGE_SPECIES = new Set([
  'bulbdog',
  'shinehorn',
  'featherlight',
  'glowtail',
  'glowbug',
  'shinehorn_charge',
]);

const MECHANICAL_SPECIES = new Set([
  'enforcer',
  'scout',
  'defense_unit',
  'mek',
  'mega_mek',
  'tek_stryder',
  'stryder',
  'voidwyrm',
  'tek_rex',
  'tek_raptor',
  'tek_stego',
  'tek_parasaur',
  'tek_quetz',
  'hover_skiff',
]);

const RARITY_SCALE: Record<string, number> = {
  common: 1,
  uncommon: 1.06,
  rare: 1.12,
  epic: 1.2,
  legendary: 1.32,
  ascendant: 1.26,
  mythic: 1.4,
};

interface SpeciesBaseline {
  health: number;
  stamina: number;
  oxygen: number;
  food: number;
  water: number;
  weight: number;
  melee_damage: number;
  movement_speed: number;
  fortitude: number;
  crafting_skill: number;
  torpidity: number;
}

const SPECIES_BASELINES: Record<string, SpeciesBaseline> = {
  dodo: { health: 60, stamina: 60, oxygen: 150, food: 450, water: 450, weight: 50, melee_damage: 100, movement_speed: 100, fortitude: 8, crafting_skill: 100, torpidity: 40 },
  parasaur: { health: 100, stamina: 80, oxygen: 150, food: 600, water: 600, weight: 280, melee_damage: 100, movement_speed: 100, fortitude: 12, crafting_skill: 100, torpidity: 180 },
  raptor: { health: 90, stamina: 100, oxygen: 150, food: 500, water: 500, weight: 140, melee_damage: 100, movement_speed: 110, fortitude: 14, crafting_skill: 100, torpidity: 180 },
  ankylo: { health: 200, stamina: 50, oxygen: 150, food: 800, water: 600, weight: 250, melee_damage: 100, movement_speed: 100, fortitude: 20, crafting_skill: 100, torpidity: 420 },
  ankylosaurus: { health: 200, stamina: 50, oxygen: 150, food: 800, water: 600, weight: 250, melee_damage: 100, movement_speed: 100, fortitude: 20, crafting_skill: 100, torpidity: 420 },
  stego: { health: 180, stamina: 60, oxygen: 150, food: 900, water: 700, weight: 310, melee_damage: 100, movement_speed: 100, fortitude: 18, crafting_skill: 100, torpidity: 380 },
  stegosaurus: { health: 180, stamina: 60, oxygen: 150, food: 900, water: 700, weight: 310, melee_damage: 100, movement_speed: 100, fortitude: 18, crafting_skill: 100, torpidity: 380 },
  dilo: { health: 70, stamina: 90, oxygen: 150, food: 450, water: 450, weight: 70, melee_damage: 100, movement_speed: 105, fortitude: 10, crafting_skill: 100, torpidity: 90 },
  trike: { health: 150, stamina: 70, oxygen: 150, food: 750, water: 650, weight: 365, melee_damage: 100, movement_speed: 100, fortitude: 16, crafting_skill: 100, torpidity: 250 },
  ptera: { health: 60, stamina: 120, oxygen: 150, food: 400, water: 400, weight: 120, melee_damage: 100, movement_speed: 120, fortitude: 10, crafting_skill: 100, torpidity: 120 },
  carno: { health: 140, stamina: 80, oxygen: 150, food: 700, water: 600, weight: 300, melee_damage: 100, movement_speed: 105, fortitude: 15, crafting_skill: 100, torpidity: 280 },
  argent: { health: 130, stamina: 140, oxygen: 150, food: 650, water: 550, weight: 260, melee_damage: 100, movement_speed: 115, fortitude: 16, crafting_skill: 100, torpidity: 260 },
  allo: { health: 110, stamina: 110, oxygen: 150, food: 700, water: 600, weight: 280, melee_damage: 100, movement_speed: 110, fortitude: 15, crafting_skill: 100, torpidity: 300 },
  mantis: { health: 80, stamina: 100, oxygen: 150, food: 450, water: 400, weight: 220, melee_damage: 100, movement_speed: 110, fortitude: 14, crafting_skill: 120, torpidity: 200 },
  rex: { health: 280, stamina: 90, oxygen: 150, food: 1400, water: 800, weight: 500, melee_damage: 120, movement_speed: 100, fortitude: 22, crafting_skill: 100, torpidity: 900 },
  t_rex: { health: 280, stamina: 90, oxygen: 150, food: 1400, water: 800, weight: 500, melee_damage: 120, movement_speed: 100, fortitude: 22, crafting_skill: 100, torpidity: 900 },
  trex: { health: 280, stamina: 90, oxygen: 150, food: 1400, water: 800, weight: 500, melee_damage: 120, movement_speed: 100, fortitude: 22, crafting_skill: 100, torpidity: 900 },
  tyrannosaurus: { health: 280, stamina: 90, oxygen: 150, food: 1400, water: 800, weight: 500, melee_damage: 120, movement_speed: 100, fortitude: 22, crafting_skill: 100, torpidity: 900 },
  tyrannosaurus_rex: { health: 280, stamina: 90, oxygen: 150, food: 1400, water: 800, weight: 500, melee_damage: 120, movement_speed: 100, fortitude: 22, crafting_skill: 100, torpidity: 900 },
  spino: { health: 180, stamina: 100, oxygen: 650, food: 1000, water: 900, weight: 350, melee_damage: 100, movement_speed: 105, fortitude: 20, crafting_skill: 100, torpidity: 700 },
};

const DEFAULT_BASELINE: SpeciesBaseline = {
  health: 100,
  stamina: 100,
  oxygen: 150,
  food: 600,
  water: 600,
  weight: 200,
  melee_damage: 100,
  movement_speed: 100,
  fortitude: 12,
  crafting_skill: 100,
  torpidity: 200,
};

const CHARGE_BASELINE = {
  charge_capacity: 400,
  charge_regeneration: 8,
  charge_emission_range: 1200,
};

const MECHANICAL_ENERGY_BASELINE = 800;

function normalizeSexValue(value: unknown): CompanionSex | null {
  if (typeof value !== 'string') return null;
  const key = value.trim().toLowerCase();
  if (key === 'male' || key === 'm' || key === '♂') return 'Male';
  if (key === 'female' || key === 'f' || key === '♀') return 'Female';
  return null;
}

/** Resolve Male/Female from payload fields, then a stable uuid hash. */
export function resolveCompanionSex(companion: CollectibleCompanion): CompanionSex {
  const record = companion as CollectibleCompanion & {
    sex?: unknown;
    gender?: unknown;
  };
  const fromPayload = normalizeSexValue(record.sex)
    ?? normalizeSexValue(record.gender)
    ?? normalizeSexValue(companion.biological_sex)
    ?? normalizeSexValue(companion.origin_metadata?._biological_sex)
    ?? normalizeSexValue(companion.origin_metadata?.biological_sex)
    ?? normalizeSexValue(companion.origin_metadata?.sex)
    ?? normalizeSexValue(companion.origin_metadata?.gender);
  if (fromPayload) return fromPayload;
  return (fnv1a(companion.uuid || companion.species || 'companion') % 2 === 0) ? 'Male' : 'Female';
}

export function companionSexSymbol(sex: CompanionSex): '♂' | '♀' {
  return sex === 'Male' ? '♂' : '♀';
}

export function fnv1a(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundStat(value: number): number {
  return Math.round(value * 10) / 10;
}

function normalizeKey(key: string): string {
  return key.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

function readStatMap(source: Record<string, number> | undefined): Record<string, number> {
  const mapped: Record<string, number> = {};
  if (!source) return mapped;
  for (const [rawKey, rawValue] of Object.entries(source)) {
    if (typeof rawValue !== 'number' || !Number.isFinite(rawValue)) continue;
    mapped[normalizeKey(rawKey)] = rawValue;
  }
  return mapped;
}

function lookupAlias(map: Record<string, number>, aliases: string[]): number | undefined {
  for (const alias of aliases) {
    const value = map[normalizeKey(alias)];
    if (typeof value === 'number' && Number.isFinite(value)) return value;
  }
  return undefined;
}

function mergeApiStat(baseValue: number | undefined, mutatedValue: number | undefined): number | undefined {
  if (mutatedValue == null) return baseValue;
  if (baseValue == null) return mutatedValue;
  // Training writes incremental gains into mutated_stats; treat a smaller
  // mutated value as a delta so live API payloads keep their base totals.
  if (mutatedValue < baseValue) return roundStat(baseValue + mutatedValue);
  return mutatedValue;
}

export function isChargeCompanion(species: string | undefined): boolean {
  const key = (species || '').trim().toLowerCase();
  if (!key) return false;
  if (CHARGE_SPECIES.has(key)) return true;
  return key.includes('charge') || key.includes('bulbdog') || key.includes('shinehorn') || key.includes('featherlight') || key.includes('glowtail');
}

export function isMechanicalCompanion(species: string | undefined): boolean {
  const key = (species || '').trim().toLowerCase();
  if (!key) return false;
  if (MECHANICAL_SPECIES.has(key)) return true;
  return key.startsWith('tek_') || key.startsWith('tek ') || key.includes('enforcer') || key.includes('stryder') || key === 'scout' || key.includes('mek');
}

function speciesBaseline(species: string | undefined): SpeciesBaseline {
  const raw = (species || '').trim().toLowerCase();
  const compact = raw.replace(/[\s-]+/g, '_');
  return SPECIES_BASELINES[raw] || SPECIES_BASELINES[compact] || DEFAULT_BASELINE;
}

function rarityScale(rarity: string | undefined): number {
  const key = (rarity || '').trim().toLowerCase();
  return RARITY_SCALE[key] ?? 1;
}

function hashJitter(uuid: string, key: string, amplitude: number): number {
  const unit = (fnv1a(`${uuid}:${key}`) % 1000) / 1000;
  return (unit * 2 - 1) * amplitude;
}

export function xpRequiredToAdvance(level: number): number {
  const lv = clamp(Math.floor(level), 1, COMPANION_MAX_LEVEL);
  if (lv >= COMPANION_MAX_LEVEL) return 0;
  return Math.round(25 * lv ** 1.45 + 15 * lv);
}

export function cumulativeXpForLevel(level: number): number {
  const target = clamp(Math.floor(level), 1, COMPANION_MAX_LEVEL);
  let total = 0;
  for (let lv = 1; lv < target; lv += 1) {
    total += xpRequiredToAdvance(lv);
  }
  return total;
}

export function levelFromExperience(experience: number): number {
  const xp = Math.max(0, experience);
  let level = 1;
  let remaining = xp;
  while (level < COMPANION_MAX_LEVEL) {
    const need = xpRequiredToAdvance(level);
    if (remaining < need) break;
    remaining -= need;
    level += 1;
  }
  return level;
}

function readPayloadExperience(companion: CollectibleCompanion): number | undefined {
  const record = companion as CollectibleCompanion & {
    xp?: unknown;
    experience?: unknown;
  };
  const candidates = [record.xp, record.experience, companion.origin_metadata?.xp, companion.origin_metadata?.experience];
  for (const candidate of candidates) {
    if (typeof candidate === 'number' && Number.isFinite(candidate) && candidate >= 0) return candidate;
    if (typeof candidate === 'string' && candidate.trim() && Number.isFinite(Number(candidate))) {
      const parsed = Number(candidate);
      if (parsed >= 0) return parsed;
    }
  }
  return undefined;
}

function legacyDisplayLevel(companion: CollectibleCompanion): number {
  const imprint = Number(companion.imprint_level);
  if (!Number.isFinite(imprint)) return 1;
  return clamp(Math.max(1, Math.round(imprint)), 1, COMPANION_MAX_LEVEL);
}

export function deriveCompanionExperience(companion: CollectibleCompanion): number {
  const payload = readPayloadExperience(companion);
  if (payload != null) return payload;
  const level = legacyDisplayLevel(companion);
  const floor = cumulativeXpForLevel(level);
  const span = xpRequiredToAdvance(level);
  if (span <= 0) return floor;
  const offset = fnv1a(`${companion.uuid}:xp`) % Math.max(1, Math.floor(span * 0.72));
  return floor + offset;
}

export function resolveCompanionProgression(companion: CollectibleCompanion): CompanionProgression {
  const experience = deriveCompanionExperience(companion);
  const level = levelFromExperience(experience);
  const floor = cumulativeXpForLevel(level);
  const xpForNextLevel = xpRequiredToAdvance(level);
  const xpIntoLevel = Math.max(0, experience - floor);
  const xpProgress = xpForNextLevel > 0 ? clamp(xpIntoLevel / xpForNextLevel, 0, 1) : 1;
  const imprint = Number(companion.imprint_level);
  const maturity = Number(companion.maturation_progress);
  return {
    level,
    experience: roundStat(experience),
    xpIntoLevel: roundStat(xpIntoLevel),
    xpForNextLevel,
    xpProgress,
    imprintPercent: Number.isFinite(imprint) ? clamp(Math.round(imprint), 0, 100) : 0,
    maturityPercent: Number.isFinite(maturity) ? clamp(Math.round(maturity * 100), 0, 100) : 0,
  };
}

function scaledBaseline(
  companion: CollectibleCompanion,
  key: CoreAttributeKey,
  level: number,
): number {
  const baseline = speciesBaseline(companion.species)[key];
  const rarity = rarityScale(companion.rarity);
  const percentage = key === 'melee_damage' || key === 'movement_speed' || key === 'crafting_skill';
  if (percentage) {
    const rarityBump = (rarity - 1) * 18;
    return roundStat(baseline + rarityBump + hashJitter(companion.uuid || companion.species, key, 3.5));
  }
  const levelScale = 1 + (Math.max(1, level) - 1) * 0.018;
  const jitterAmp = Math.max(1.5, baseline * 0.04);
  return roundStat(baseline * rarity * levelScale + hashJitter(companion.uuid || companion.species, key, jitterAmp));
}

function careRatio(value: number | undefined): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  return clamp(value, 0, 1);
}

function formatAttribute(value: number, unit: '' | '%'): string {
  const rendered = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return `${rendered}${unit}`;
}

function resolveNumericAttribute(
  companion: CollectibleCompanion,
  key: CompanionAttributeKey,
  fallback: number,
): number {
  const def = ATTRIBUTE_DEFS[key];
  const baseMap = readStatMap(companion.base_stats);
  const mutatedMap = readStatMap(companion.mutated_stats);
  const merged = mergeApiStat(lookupAlias(baseMap, def.aliases), lookupAlias(mutatedMap, def.aliases));
  if (merged != null) return roundStat(merged);
  return roundStat(fallback);
}

export function resolveCompanionAttributes(companion: CollectibleCompanion): ResolvedCompanionSheet {
  const progression = resolveCompanionProgression(companion);
  const charge = isChargeCompanion(companion.species);
  const mechanical = isMechanicalCompanion(companion.species);
  const hunger = careRatio(companion.care_state?.hunger);
  const careEnergy = careRatio(companion.care_state?.energy);

  const attributes: ResolvedCompanionAttribute[] = CORE_ATTRIBUTE_KEYS.map((key) => {
    const def = ATTRIBUTE_DEFS[key];
    let fallback = scaledBaseline(companion, key, progression.level);
    if (key === 'food' && hunger != null) {
      const apiFood = mergeApiStat(
        lookupAlias(readStatMap(companion.base_stats), def.aliases),
        lookupAlias(readStatMap(companion.mutated_stats), def.aliases),
      );
      if (apiFood == null) fallback = roundStat(fallback * hunger);
    }
    const value = resolveNumericAttribute(companion, key, fallback);
    return {
      key,
      traitType: def.traitType,
      value,
      displayType: def.displayType,
      unit: def.unit,
      formatted: formatAttribute(value, def.unit),
    };
  });

  if (charge) {
    for (const key of CHARGE_ATTRIBUTE_KEYS) {
      const def = ATTRIBUTE_DEFS[key];
      const rarity = rarityScale(companion.rarity);
      const fallback = roundStat(
        CHARGE_BASELINE[key] * rarity + hashJitter(companion.uuid || companion.species, key, CHARGE_BASELINE[key] * 0.05),
      );
      const value = resolveNumericAttribute(companion, key, fallback);
      attributes.push({
        key,
        traitType: def.traitType,
        value,
        displayType: def.displayType,
        unit: def.unit,
        formatted: formatAttribute(value, def.unit),
      });
    }
  }

  if (mechanical) {
    const def = ATTRIBUTE_DEFS.energy;
    const apiEnergy = mergeApiStat(
      lookupAlias(readStatMap(companion.base_stats), def.aliases),
      lookupAlias(readStatMap(companion.mutated_stats), def.aliases),
    );
    let fallback = roundStat(
      MECHANICAL_ENERGY_BASELINE * rarityScale(companion.rarity)
        + hashJitter(companion.uuid || companion.species, 'energy', 24),
    );
    if (apiEnergy == null && careEnergy != null) fallback = roundStat(fallback * careEnergy);
    const value = apiEnergy != null ? roundStat(apiEnergy) : fallback;
    attributes.push({
      key: 'energy',
      traitType: def.traitType,
      value,
      displayType: def.displayType,
      unit: def.unit,
      formatted: formatAttribute(value, def.unit),
    });
  }

  return { attributes, progression, charge, mechanical };
}

export function companionGlanceStats(companion: CollectibleCompanion): string {
  const sheet = resolveCompanionAttributes(companion);
  const health = sheet.attributes.find((attr) => attr.key === 'health');
  const food = sheet.attributes.find((attr) => attr.key === 'food');
  const melee = sheet.attributes.find((attr) => attr.key === 'melee_damage');
  return `HP ${health?.formatted ?? '—'} · Food ${food?.formatted ?? '—'} · Melee ${melee?.formatted ?? '—'}`;
}

export function buildCompanionNftMetadata(
  companion: CollectibleCompanion,
  rosterIndex = 0,
): CompanionNftMetadata {
  const sheet = resolveCompanionAttributes(companion);
  const rarity = resolveCollectibleRarity(companion.rarity, companion.life_stage);
  const serial = formatEditionSerial(companion.uuid, rosterIndex);
  const generation = companion.generation && companion.generation > 0 ? companion.generation : 1;
  const sex = resolveCompanionSex(companion);
  const swatches = colorRegionSwatches(companion);
  const colorRegions: Record<string, string> = {};
  for (const id of COLOR_REGION_IDS) {
    const swatch = swatches.find((item) => item.id === id);
    colorRegions[id] = swatch?.unused ? 'unused' : (swatch?.colorName || swatch?.hex || 'unknown');
  }

  const attributes: NftMetadataAttribute[] = [
    { trait_type: 'Species', value: titleCase(companion.species) },
    { trait_type: 'Rarity', value: rarity.label },
    { trait_type: 'Sex', value: sex },
    { trait_type: 'Level', value: sheet.progression.level, display_type: 'number' },
    { trait_type: 'Experience', value: sheet.progression.experience, display_type: 'number' },
    { trait_type: 'Imprint', value: sheet.progression.imprintPercent, display_type: 'boost_percentage' },
    { trait_type: 'Maturity', value: sheet.progression.maturityPercent, display_type: 'boost_percentage' },
    { trait_type: 'Generation', value: generation, display_type: 'number' },
    ...COLOR_REGION_IDS.map((id) => ({
      trait_type: id,
      value: colorRegions[id],
    })),
    ...sheet.attributes.map((attr) => ({
      trait_type: attr.traitType,
      value: attr.value,
      display_type: attr.displayType,
    })),
  ];

  return {
    name: companionDisplayName(companion),
    description: `${titleCase(companion.species)} companion from the TekTribe Sanctuary. ${NFT_EDITION}.`,
    edition: NFT_EDITION,
    properties: {
      uuid: companion.uuid,
      serial,
      species: companion.species,
      rarity: rarity.label,
      sex,
      level: sheet.progression.level,
      generation,
      color_regions: colorRegions,
    },
    attributes,
  };
}
