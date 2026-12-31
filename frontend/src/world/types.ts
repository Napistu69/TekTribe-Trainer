export type ToolTier = 'stone' | 'metal' | 'tek';

export type NodeType =
  | 'stone_outcrop'
  | 'copper_vein'
  | 'stonecrest_crystal'
  | 'mycelial_geode';

export interface WorldTool {
  tier: ToolTier;
  glb: string;
  unlocked: boolean;
}

import type { WorldFieldSpecies } from './worldCompanionCatalog';

export type { WorldFieldSpecies as FieldCompanion } from './worldCompanionCatalog';

export interface WorldNode {
  node_id: string;
  type: NodeType;
  x: number;
  z: number;
  strikes_required: number;
  min_tool: ToolTier;
  respawn_in: number;
  buried?: boolean;
  revealed?: boolean;
  reveal_remaining_s?: number;
}

export interface WorldCompanion {
  uuid: string;
  species: string;
  name: string | null;
  has_3d: boolean;
}

export interface WorldDaily {
  harvests_used: number;
  harvests_today?: number;
  harvests_cap: number | null;
  daily_cap?: number | null;
  cap_enabled?: boolean;
  reset_at: string;
}

export interface SonarTuning {
  collar_equipped: boolean;
  collar_active?: boolean;
  radius_m: number | null;
  cooldown_s?: number;
  reveal_duration_s?: number;
  cooldown_delta_s: number;
  pin_duration_s: number | null;
  cooldown_remaining_s?: number;
}

export interface SonarResult {
  radius: number;
  cooldown_s: number;
  reveal_duration_s: number;
  collar_active: boolean;
  revealed_node_ids: string[];
  revealed_nodes: WorldNode[];
}

export interface WorldState {
  zone_id: string;
  unlocked: boolean;
  unlock: {
    type: string;
    threshold: number;
    best_imprint: number;
  };
  tool_tier: ToolTier;
  tools: WorldTool[];
  equipped_gear: string[];
  parasaur_sonar?: SonarTuning;
  sonar?: SonarTuning;
  pickup_radius_bonus_m?: number;
  tek_magnet_m?: number;
  active_companion: WorldCompanion | null;
  active_field_companion?: WorldFieldSpecies;
  field_companions?: Partial<Record<WorldFieldSpecies, WorldCompanion | null>>;
  active_guide: { guide_id: string; glb: string | null };
  nodes: WorldNode[];
  daily: WorldDaily;
}

export interface HarvestMaterial {
  item_id: string;
  name: string;
  quantity: number;
  rarity: string;
}

export interface CollarBonus {
  kind: string;
  item_id: string;
  name: string;
  amount: number;
  note: string;
}

export interface HarnessBonus {
  item_id: string;
  amount: number;
  note: string;
}

export interface HarvestResult {
  success: boolean;
  node_id: string;
  dust_gained: number;
  shards_gained?: number;
  bonus_roll?: { kind: string; amount: number; dodo_dust?: number; collar_bonus?: CollarBonus } | null;
  collar_bonus?: CollarBonus | null;
  harness_bonus?: HarnessBonus | null;
  materials: HarvestMaterial[];
  dust_balance: number;
  shard_balance?: number;
  tool_tier?: ToolTier;
  respawn_in: number;
  daily: WorldDaily;
}

export const TIER_FEEL: Record<ToolTier, { swingMs: number; hitstopMs: number }> = {
  stone: { swingMs: 750, hitstopMs: 50 },
  metal: { swingMs: 580, hitstopMs: 35 },
  tek: { swingMs: 450, hitstopMs: 20 },
};

export const TIER_TOO_LOW = 'Tier too low — craft Metal Pickaxe at the Forge';

export interface Vec2 {
  x: number;
  z: number;
}

export const TOOL_RANK: Record<ToolTier, number> = {
  stone: 1,
  metal: 2,
  tek: 3,
};

export const BASE_PICKUP_RADIUS_M = 2;

export const EXPECTED_YIELD_MIN: Record<ToolTier, Partial<Record<NodeType, { name: string; min: number }>>> = {
  stone: {
    stone_outcrop: { name: 'Stone Chip', min: 4 },
    copper_vein: { name: 'Copper Ore', min: 1 },
  },
  metal: {
    stone_outcrop: { name: 'Stone Chip', min: 8 },
    copper_vein: { name: 'Copper Ore', min: 5 },
    stonecrest_crystal: { name: 'Stonecrest Crystal', min: 4 },
    mycelial_geode: { name: 'Mycelial Geode', min: 2 },
  },
  tek: {
    stone_outcrop: { name: 'Stone Chip', min: 12 },
    copper_vein: { name: 'Copper Ore', min: 9 },
    stonecrest_crystal: { name: 'Stonecrest Crystal', min: 8 },
    mycelial_geode: { name: 'Mycelial Geode', min: 5 },
  },
};

export function effectivePickupRadiusM(
  pickupBonusM = 0,
  tekMagnetM = 0,
): number {
  return BASE_PICKUP_RADIUS_M + Math.max(0, pickupBonusM) + Math.max(0, tekMagnetM);
}

export function harvestCompanionUuid(state: WorldState): string | null {
  const field = state.active_field_companion ?? 'dodo';
  const matched = state.field_companions?.[field];
  if (matched?.uuid) return matched.uuid;
  const active = state.active_companion;
  if (active && (active.species || '').toLowerCase() === field) return active.uuid;
  return active?.uuid ?? null;
}

export const NODE_GLB: Record<NodeType, string> = {
  stone_outcrop: '/assets/3d/nodes/node_stone_chip_v01.glb',
  copper_vein: '/assets/3d/nodes/node_copper_ore_v01.glb',
  stonecrest_crystal: '/assets/3d/nodes/node_stonecrest_crystal_v01.glb',
  mycelial_geode: '/assets/3d/nodes/node_mycelial_geode_v01.glb',
};
