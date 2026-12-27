import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { PILLAR_TABS } from '../../navigation/pillars';
import {
  CARE_ACTION_ICON_FILES,
  CARE_ACTION_ICONS,
  EXPEDITION_BADGE_FILES,
  EXPEDITION_BADGE_ICONS,
  NAV_ICON_FILES,
  NAV_ICONS,
  P2_ICON_FILES,
  P2_ID_TO_FILE,
  TRAINING_GAME_ICON_FILES,
  TRAINING_GAME_ICONS,
  UI_ICON_DIR,
  getCareActionIcon,
  getExpeditionBadgeIcon,
  getNavIcon,
  getTrainingGameIcon,
} from '../uiIcons';

const frontendRoot = resolve(__dirname, '../../..');
const repoRoot = resolve(frontendRoot, '..');
const iconsDir = resolve(frontendRoot, 'public/assets/icons');
const srcRoot = resolve(frontendRoot, 'src');

function readSrc(relativePath: string): string {
  return readFileSync(resolve(srcRoot, relativePath), 'utf8');
}

describe('P2 UI icons', () => {
  it('keeps all 17 staged PNG files in frontend/public/assets/icons', () => {
    expect(P2_ICON_FILES).toHaveLength(17);
    for (const file of P2_ICON_FILES) {
      expect(existsSync(resolve(iconsDir, file))).toBe(true);
    }
  });

  it('resolves every mapped pillar, training game, care action, and expedition badge to an existing file', () => {
    const mappedFiles = new Set(Object.values(P2_ID_TO_FILE));
    expect(mappedFiles.size).toBe(17);
    for (const file of mappedFiles) {
      expect(P2_ICON_FILES).toContain(file);
      expect(existsSync(resolve(iconsDir, file))).toBe(true);
    }

    for (const tab of PILLAR_TABS) {
      expect(NAV_ICON_FILES[tab.id]).toBeDefined();
      expect(getNavIcon(tab.id)).toBe(`${UI_ICON_DIR}/${NAV_ICON_FILES[tab.id]}`);
      expect(tab.image).toBe(NAV_ICONS[tab.id]);
      expect(existsSync(resolve(iconsDir, NAV_ICON_FILES[tab.id]))).toBe(true);
    }

    for (const [gameId, file] of Object.entries(TRAINING_GAME_ICON_FILES)) {
      expect(getTrainingGameIcon(gameId)).toBe(`${UI_ICON_DIR}/${file}`);
      expect(TRAINING_GAME_ICONS[gameId as keyof typeof TRAINING_GAME_ICONS]).toBe(`${UI_ICON_DIR}/${file}`);
    }

    for (const [action, file] of Object.entries(CARE_ACTION_ICON_FILES)) {
      expect(getCareActionIcon(action)).toBe(`${UI_ICON_DIR}/${file}`);
      expect(CARE_ACTION_ICONS[action as keyof typeof CARE_ACTION_ICONS]).toBe(`${UI_ICON_DIR}/${file}`);
    }

    expect(getExpeditionBadgeIcon('locked')).toBe('/assets/icons/badge_locked.png');
    expect(getExpeditionBadgeIcon('unlocked')).toBe('/assets/icons/badge_unlocked.png');
    expect(getExpeditionBadgeIcon(false)).toBe(EXPEDITION_BADGE_ICONS.locked);
    expect(getExpeditionBadgeIcon(true)).toBe(EXPEDITION_BADGE_ICONS.unlocked);
    expect(EXPEDITION_BADGE_FILES.locked).toBe('badge_locked.png');
    expect(EXPEDITION_BADGE_FILES.unlocked).toBe('badge_unlocked.png');
  });

  it('maps every live training mini-game ID from the backend catalog', () => {
    const training = readFileSync(resolve(repoRoot, 'backend/app/services/training_service.py'), 'utf8');
    const catalog = training.split('GENERAL_MINI_GAMES')[0];
    const gameIds = [...catalog.matchAll(/"([a-z_]+)": \{"name":/g)].map((match) => match[1]);
    expect(gameIds).toEqual([
      'target_tap',
      'rhythm_graze',
      'sprint_course',
      'sky_glide',
      'charge_line',
      'alpha_resolve',
    ]);
    for (const gameId of gameIds) {
      expect(TRAINING_GAME_ICON_FILES[gameId as keyof typeof TRAINING_GAME_ICON_FILES]).toBeDefined();
      expect(getTrainingGameIcon(gameId)).toBeTruthy();
    }
  });

  it('wires the four P2 surfaces to the dedicated icon maps', () => {
    const pillars = readSrc('navigation/pillars.ts');
    const shell = readSrc('components/layout/AppShell.tsx');
    const training = readSrc('views/TrainingView.tsx');
    const care = readSrc('components/companions/CompanionCareActions.tsx');
    const explore = readSrc('views/ExploreView.tsx');

    expect(pillars).toContain("getNavIcon('map')");
    expect(pillars).toContain("getNavIcon('explore')");
    expect(pillars).toContain("getNavIcon('hatchery')");
    expect(pillars).toContain("getNavIcon('camp')");
    expect(pillars).toContain("getNavIcon('shop')");
    expect(pillars).not.toContain('habitat.png');
    expect(pillars).not.toContain('Stonecrest_Square.avif');
    expect(pillars).not.toContain('camp_bg.jpg');
    expect(pillars).not.toContain('ELE_Dust.png');
    expect(shell).toContain('className="nav-image"');
    expect(shell).toContain('alt={tab.label}');

    expect(training).toContain('getTrainingGameIcon');
    expect(training).not.toContain("icon: '🎯'");
    expect(training).not.toContain("icon: '🎵'");
    expect(training).not.toContain("icon: '⚡'");
    expect(training).not.toContain("icon: '🏃'");
    expect(training).not.toContain("icon: '🌤️'");
    expect(training).not.toContain("icon: '👑'");

    expect(care).toContain("getCareActionIcon('feed')");
    expect(care).toContain("getCareActionIcon('imprint')");
    expect(care).toContain("getCareActionIcon('elixir')");
    expect(care).toContain("getCareActionIcon('rest')");
    expect(care).not.toContain('🥩');
    expect(care).not.toContain('💚');
    expect(care).not.toContain('🧪');
    expect(care).not.toContain('💤');
    expect(care).toContain('AssetIcon id={item.item_id}');

    expect(explore).toContain("getExpeditionBadgeIcon('locked')");
    expect(explore).toContain("getExpeditionBadgeIcon('unlocked')");
    expect(explore).not.toContain('🔒');
  });
});
