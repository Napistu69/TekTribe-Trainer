/** Centralized P1 Ancient Future Tek 2D icon maps. Filenames stay exact; IDs match backend catalogs. */

export const P1_ICON_DIR = '/assets/icons';

export const P1_ICON_FILES = [
  'incubator_hearth.png',
  'incubator_ember_pod.png',
  'incubator_resonance_cradle.png',
  'incubator_tek_cryo_chamber.png',
  'incubator_aetheric_chamber.png',
  'item_meat.png',
  'item_jerky.png',
  'item_berries.png',
  'item_crops.png',
  'item_imprint_elixir.png',
  'stone_chip.png',
  'copper_ore.png',
  'stonecrest_crystal.png',
  'mycelial_geode.png',
  'pickaxe_stone.png',
  'pickaxe_metal.png',
  'pickaxe_tek.png',
  'gear_dodo_forage_satchel.png',
  'gear_parasaur_resonance_collar.png',
  'gear_ankylo_reinforced_harness.png',
] as const;

export type P1IconFile = (typeof P1_ICON_FILES)[number];

export type AssetIconSize = 'card' | 'compact';

function iconPath(file: P1IconFile): string {
  return `${P1_ICON_DIR}/${file}`;
}

/** Backend `incubator_type` values from `incubators.json`. */
export const INCUBATOR_ICON_FILES: Record<string, P1IconFile> = {
  hearth_permanent: 'incubator_hearth.png',
  ember_pod: 'incubator_ember_pod.png',
  resonance_cradle: 'incubator_resonance_cradle.png',
  tek_cryo_chamber: 'incubator_tek_cryo_chamber.png',
  aetheric_permanent: 'incubator_aetheric_chamber.png',
};

/** Shop / care item IDs from `shop_items.json` plus the legacy elixir alias. */
export const SHOP_ITEM_ICON_FILES: Record<string, P1IconFile> = {
  meat: 'item_meat.png',
  jerky: 'item_jerky.png',
  berries: 'item_berries.png',
  crops: 'item_crops.png',
  imprint_elixir: 'item_imprint_elixir.png',
  imprint_boost: 'item_imprint_elixir.png',
};

/** Mining material IDs from `mining_materials.json`. */
export const MINING_MATERIAL_ICON_FILES: Record<string, P1IconFile> = {
  stone_chip: 'stone_chip.png',
  copper_ore: 'copper_ore.png',
  stonecrest_crystal: 'stonecrest_crystal.png',
  mycelial_geode: 'mycelial_geode.png',
};

/**
 * Forge tool / gear IDs from `forge_blueprints.json`, the always-owned stone pickaxe,
 * and world tool tiers used by `/world` HUD.
 */
export const FORGE_ITEM_ICON_FILES: Record<string, P1IconFile> = {
  tool_stone_pickaxe: 'pickaxe_stone.png',
  tool_metal_pickaxe: 'pickaxe_metal.png',
  tool_tek_pickaxe: 'pickaxe_tek.png',
  stone: 'pickaxe_stone.png',
  metal: 'pickaxe_metal.png',
  tek: 'pickaxe_tek.png',
  gear_dodo_satchel: 'gear_dodo_forage_satchel.png',
  gear_parasaur_collar: 'gear_parasaur_resonance_collar.png',
  gear_ankylo_harness: 'gear_ankylo_reinforced_harness.png',
};

export const P1_ID_TO_FILE: Record<string, P1IconFile> = {
  ...INCUBATOR_ICON_FILES,
  ...SHOP_ITEM_ICON_FILES,
  ...MINING_MATERIAL_ICON_FILES,
  ...FORGE_ITEM_ICON_FILES,
};

function mapIcons(files: Record<string, P1IconFile>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(files).map(([id, file]) => [id, iconPath(file)]),
  );
}

export const INCUBATOR_ICONS = mapIcons(INCUBATOR_ICON_FILES);
export const SHOP_ITEM_ICONS = mapIcons(SHOP_ITEM_ICON_FILES);
export const MINING_MATERIAL_ICONS = mapIcons(MINING_MATERIAL_ICON_FILES);
export const FORGE_ITEM_ICONS = mapIcons(FORGE_ITEM_ICON_FILES);

export function getIncubatorIcon(incubatorType: string | null | undefined): string | null {
  if (!incubatorType) return null;
  return INCUBATOR_ICONS[incubatorType] ?? null;
}

export function getShopItemIcon(itemId: string | null | undefined): string | null {
  if (!itemId) return null;
  return SHOP_ITEM_ICONS[itemId] ?? null;
}

export function getMiningMaterialIcon(itemId: string | null | undefined): string | null {
  if (!itemId) return null;
  return MINING_MATERIAL_ICONS[itemId] ?? null;
}

export function getForgeItemIcon(itemId: string | null | undefined): string | null {
  if (!itemId) return null;
  return FORGE_ITEM_ICONS[itemId] ?? null;
}

export function getPickaxeIcon(tier: string | null | undefined): string | null {
  if (!tier) return null;
  return FORGE_ITEM_ICONS[tier] ?? FORGE_ITEM_ICONS[`tool_${tier}_pickaxe`] ?? null;
}

export function getAssetIcon(id: string | null | undefined): string | null {
  if (!id) return null;
  const file = P1_ID_TO_FILE[id];
  return file ? iconPath(file) : null;
}

export function assetIconFileForId(id: string): P1IconFile | null {
  return P1_ID_TO_FILE[id] ?? null;
}
