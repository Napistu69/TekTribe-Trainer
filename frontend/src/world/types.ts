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

export type FieldCompanion = 'dodo' | 'parasaur';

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
  active_field_companion?: FieldCompanion;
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

export interface HarvestResult {
  success: boolean;
  node_id: string;
  dust_gained: number;
  shards_gained?: number;
  bonus_roll?: { kind: string; amount: number; dodo_dust?: number; collar_bonus?: CollarBonus } | null;
  collar_bonus?: CollarBonus | null;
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

export const NODE_GLB: Record<NodeType, string> = {
  stone_outcrop: '/assets/3d/nodes/node_stone_chip_v01.glb',
  copper_vein: '/assets/3d/nodes/node_copper_ore_v01.glb',
  stonecrest_crystal: '/assets/3d/nodes/node_stonecrest_crystal_v01.glb',
  mycelial_geode: '/assets/3d/nodes/node_mycelial_geode_v01.glb',
};
