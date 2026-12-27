import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import {
  FORGE_ITEM_ICON_FILES,
  INCUBATOR_ICON_FILES,
  MINING_MATERIAL_ICON_FILES,
  P1_ICON_DIR,
  P1_ICON_FILES,
  P1_ID_TO_FILE,
  SHOP_ITEM_ICON_FILES,
  getAssetIcon,
  getForgeItemIcon,
  getIncubatorIcon,
  getMiningMaterialIcon,
  getPickaxeIcon,
  getShopItemIcon,
} from '../assetIcons';

const frontendRoot = resolve(__dirname, '../../..');
const repoRoot = resolve(frontendRoot, '..');
const iconsDir = resolve(frontendRoot, 'public/assets/icons');

function readJson<T>(relativePath: string): T {
  return JSON.parse(readFileSync(resolve(repoRoot, relativePath), 'utf8')) as T;
}

describe('P1 asset icons', () => {
  it('keeps all 20 staged PNG files in frontend/public/assets/icons', () => {
    expect(P1_ICON_FILES).toHaveLength(20);
    for (const file of P1_ICON_FILES) {
      expect(existsSync(resolve(iconsDir, file))).toBe(true);
    }
  });

  it('resolves every mapped ID to an existing icon file', () => {
    const mappedFiles = new Set(Object.values(P1_ID_TO_FILE));
    expect(mappedFiles.size).toBe(20);
    for (const [id, file] of Object.entries(P1_ID_TO_FILE)) {
      expect(P1_ICON_FILES).toContain(file);
      expect(existsSync(resolve(iconsDir, file))).toBe(true);
      expect(getAssetIcon(id)).toBe(`${P1_ICON_DIR}/${file}`);
    }
  });

  it('maps every backend incubator, shop, material, and forge ID', () => {
    const incubators = readJson<{ incubators: Array<{ incubator_type: string }> }>(
      'backend/app/data/incubators.json',
    );
    const shop = readJson<{ shop_items: Array<{ item_id: string }> }>(
      'backend/app/data/shop_items.json',
    );
    const materials = readJson<{ materials: Array<{ item_id: string }> }>(
      'backend/app/data/mining_materials.json',
    );
    const forge = readJson<{ blueprints: Array<{ item_id: string; ingredients: Array<{ id: string; type: string }> }> }>(
      'backend/app/data/forge_blueprints.json',
    );

    for (const item of incubators.incubators) {
      expect(INCUBATOR_ICON_FILES[item.incubator_type]).toBeDefined();
      expect(getIncubatorIcon(item.incubator_type)).toBeTruthy();
    }
    for (const item of shop.shop_items) {
      expect(SHOP_ITEM_ICON_FILES[item.item_id]).toBeDefined();
      expect(getShopItemIcon(item.item_id)).toBeTruthy();
    }
    for (const item of materials.materials) {
      expect(MINING_MATERIAL_ICON_FILES[item.item_id]).toBeDefined();
      expect(getMiningMaterialIcon(item.item_id)).toBeTruthy();
    }
    expect(getForgeItemIcon('tool_stone_pickaxe')).toBe('/assets/icons/pickaxe_stone.png');
    expect(getPickaxeIcon('stone')).toBe('/assets/icons/pickaxe_stone.png');
    expect(getPickaxeIcon('metal')).toBe('/assets/icons/pickaxe_metal.png');
    expect(getPickaxeIcon('tek')).toBe('/assets/icons/pickaxe_tek.png');
    for (const blueprint of forge.blueprints) {
      expect(FORGE_ITEM_ICON_FILES[blueprint.item_id]).toBeDefined();
      expect(getForgeItemIcon(blueprint.item_id)).toBeTruthy();
      for (const ingredient of blueprint.ingredients) {
        if (ingredient.type === 'currency') continue;
        expect(getAssetIcon(ingredient.id)).toBeTruthy();
      }
    }
  });

  it('maps the live catalog IDs that differ from icon filenames', () => {
    expect(getIncubatorIcon('hearth_permanent')).toBe('/assets/icons/incubator_hearth.png');
    expect(getIncubatorIcon('aetheric_permanent')).toBe('/assets/icons/incubator_aetheric_chamber.png');
    expect(getForgeItemIcon('gear_dodo_satchel')).toBe('/assets/icons/gear_dodo_forage_satchel.png');
    expect(getForgeItemIcon('gear_parasaur_collar')).toBe('/assets/icons/gear_parasaur_resonance_collar.png');
    expect(getForgeItemIcon('gear_ankylo_harness')).toBe('/assets/icons/gear_ankylo_reinforced_harness.png');
    expect(getShopItemIcon('imprint_boost')).toBe('/assets/icons/item_imprint_elixir.png');
  });
});
