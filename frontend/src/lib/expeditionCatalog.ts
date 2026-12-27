export const EXPEDITION_BIOME_IDS = [
  'verdant_hollow',
  'mirelands',
  'stonecrest',
  'emberfall',
  'tek_ruins',
  'void_center',
] as const;

export type ExpeditionBiomeId = (typeof EXPEDITION_BIOME_IDS)[number];

export interface BiomeUnlockCriteria {
  type: string;
  threshold: number;
  description: string;
  icon: string;
}

export interface Biome {
  zone_id: ExpeditionBiomeId;
  name: string;
  description: string;
  resources: string[];
  risk_level: number;
  in_phase1: boolean;
  imagePrefix: string;
  rewards: string[];
  unlock_criteria?: BiomeUnlockCriteria;
}

export interface BiomeProgress {
  zone_id: string;
  criteria_type: string;
  description: string;
  icon: string;
  current: number;
  threshold: number;
  unlocked: boolean;
  progress_percent: number;
}

export interface CompanionResult {
  companion_uuid: string;
  species: string;
  injured?: boolean;
  success?: boolean;
  dust_gained?: number;
  companion_injured?: boolean;
  imprint_change?: number;
}

export interface ExpeditionResult {
  companion_uuids?: string[];
  companion_results?: CompanionResult[];
  rewards?: Record<string, number>;
  total_dust_gained?: number;
  total_shards_gained?: number;
  total_cuboids_gained?: number;
  eggs_gained?: number;
}

export interface Expedition {
  uuid: string;
  companion_uuids: string[];
  biome_zone: string;
  dispatched_at: string;
  returns_at: string;
  status: string;
  risk_level: number;
  result?: ExpeditionResult;
}

export interface CollectResponse {
  expedition_uuid: string;
  biome_zone: string;
  companion_results: CompanionResult[];
  rewards: Record<string, number>;
  total_dust_gained: number;
  total_shards_gained: number;
  total_cuboids_gained: number;
  eggs_gained: number;
}

export const BIOMES: Biome[] = [
  { zone_id: 'verdant_hollow', name: 'Verdant Hollow', description: 'A lush forest clearing with gentle creatures and abundant resources. Perfect for new companions.', resources: ['Dust', 'Meat', 'Berries', 'Common Eggs'], risk_level: 0.125, in_phase1: true, imagePrefix: 'Verdant_Hollow', rewards: ['Dust', 'Meat', 'Berries', 'Common Egg', 'Uncommon Egg'] },
  { zone_id: 'mirelands', name: 'Mirelands', description: 'A swampy wetland teeming with rare herbs and hidden dangers.', resources: ['Dust', 'Shards', 'Jerky', 'Crops', 'Uncommon Eggs'], risk_level: 0.3, in_phase1: false, imagePrefix: 'Mirelands', rewards: ['Dust', 'Shards', 'Jerky', 'Crops', 'Uncommon Egg', 'Rare Egg'], unlock_criteria: { type: 'adult_companions', threshold: 1, description: 'Raise your first Adult companion', icon: '🦕' } },
  { zone_id: 'stonecrest', name: 'Stonecrest', description: 'Mountain peaks offering rare minerals and challenging climbs.', resources: ['Dust', 'Shards', 'Tek', 'Rare Eggs'], risk_level: 0.5, in_phase1: false, imagePrefix: 'Stonecrest', rewards: ['Dust', 'Shards', 'Tek', 'Rare Egg', 'Epic Egg'], unlock_criteria: { type: 'dust_spent', threshold: 1000, description: 'Spend 1,000 Dust total', icon: '✨' } },
  { zone_id: 'emberfall', name: 'Emberfall', description: 'Volcanic terrain with rare minerals and extreme hazards.', resources: ['Dust', 'Shards', 'Tek', 'Rare Eggs'], risk_level: 0.7, in_phase1: false, imagePrefix: 'Emberfall', rewards: ['Dust', 'Shards', 'Tek', 'Rare Egg', 'Epic Egg'], unlock_criteria: { type: 'shards_spent', threshold: 1000, description: 'Spend 1,000 Shards total', icon: '💎' } },
  { zone_id: 'tek_ruins', name: 'Tek Ruins', description: 'Ancient ruins filled with Oracle fragments and technological remnants.', resources: ['Dust', 'Shards', 'Tek', 'Imprint Boost', 'Epic Eggs'], risk_level: 0.8, in_phase1: false, imagePrefix: 'Tek_Ruins', rewards: ['Dust', 'Shards', 'Tek', 'Imprint Boost', 'Epic Egg', 'Ascendant Egg'], unlock_criteria: { type: 'expeditions_completed', threshold: 250, description: 'Complete 250 expeditions', icon: '🗺️' } },
  { zone_id: 'void_center', name: 'Void Center', description: 'A liminal space between worlds, filled with legacy fragments and rescue signals.', resources: ['Dust', 'Shards', 'Tek', 'Epic Eggs'], risk_level: 0.9, in_phase1: false, imagePrefix: 'Void_Center', rewards: ['Dust', 'Shards', 'Tek', 'Epic Egg', 'Ascendant Egg'], unlock_criteria: { type: 'expeditions_completed', threshold: 500, description: 'Complete 500 expeditions', icon: '🌌' } },
];

export function isExpeditionBiomeId(value: string | undefined): value is ExpeditionBiomeId {
  return EXPEDITION_BIOME_IDS.includes(value as ExpeditionBiomeId);
}

export function getBiome(zoneId: string | undefined): Biome | undefined {
  return BIOMES.find((biome) => biome.zone_id === zoneId);
}

export function getBiomeName(zoneId: string): string {
  return getBiome(zoneId)?.name ?? zoneId;
}

export function biomeLandscapeSrc(imagePrefix: string): string {
  return `/assets/Explore & Biomes/${imagePrefix}_Landscape.avif`;
}

export function biomeSquareSrc(imagePrefix: string): string {
  return `/assets/Explore & Biomes/${imagePrefix}_Square.avif`;
}

export function biomeExpeditionPath(zoneId: string): string {
  return `/camp/expeditions/${zoneId}`;
}
