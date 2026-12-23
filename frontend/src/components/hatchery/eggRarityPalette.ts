export const EGG_RARITIES = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
  'ascendant',
] as const;

export type EggRarity = (typeof EGG_RARITIES)[number];

export interface EggRarityLook {
  name: string;
  color: string;
  emissiveStrength: number;
  roughness: number;
  uiText: string;
  uiBorder: string;
  uiGlow: string;
  uiPillBg: string;
}

/** Canonical Weaver palette from egg_rarity_palette.json (Dec 21, 2026). */
export const EGG_RARITY_PALETTE: Record<EggRarity, EggRarityLook> = {
  common: {
    name: 'Common',
    color: '#FFFFFF',
    emissiveStrength: 0.0,
    roughness: 0.38,
    uiText: '#F4F1EA',
    uiBorder: '#E8E4DA',
    uiGlow: 'rgba(244, 241, 234, 0.45)',
    uiPillBg: 'rgba(244, 241, 234, 0.14)',
  },
  uncommon: {
    name: 'Uncommon',
    color: '#00FF00',
    emissiveStrength: 2.0,
    roughness: 0.3,
    uiText: '#7CFF7C',
    uiBorder: '#00FF00',
    uiGlow: 'rgba(0, 255, 0, 0.45)',
    uiPillBg: 'rgba(0, 80, 0, 0.42)',
  },
  rare: {
    name: 'Rare',
    color: '#0000FF',
    emissiveStrength: 2.0,
    roughness: 0.3,
    uiText: '#9BB6FF',
    uiBorder: '#5B84FF',
    uiGlow: 'rgba(91, 132, 255, 0.62)',
    uiPillBg: 'rgba(18, 36, 120, 0.62)',
  },
  epic: {
    name: 'Epic',
    color: '#FF00FF',
    emissiveStrength: 2.0,
    roughness: 0.3,
    uiText: '#FF8CFF',
    uiBorder: '#FF00FF',
    uiGlow: 'rgba(255, 0, 255, 0.48)',
    uiPillBg: 'rgba(90, 0, 90, 0.48)',
  },
  legendary: {
    name: 'Legendary',
    color: '#FFFF00',
    emissiveStrength: 2.0,
    roughness: 0.3,
    uiText: '#FFF56A',
    uiBorder: '#FFFF00',
    uiGlow: 'rgba(255, 255, 0, 0.42)',
    uiPillBg: 'rgba(90, 80, 0, 0.46)',
  },
  mythic: {
    name: 'Mythic',
    color: '#FF0000',
    emissiveStrength: 2.0,
    roughness: 0.3,
    uiText: '#FF7A7A',
    uiBorder: '#FF0000',
    uiGlow: 'rgba(255, 0, 0, 0.48)',
    uiPillBg: 'rgba(110, 8, 8, 0.5)',
  },
  ascendant: {
    name: 'Ascendant',
    color: '#00FFFF',
    emissiveStrength: 2.0,
    roughness: 0.3,
    uiText: '#7AFFFF',
    uiBorder: '#00FFFF',
    uiGlow: 'rgba(0, 255, 255, 0.48)',
    uiPillBg: 'rgba(0, 80, 90, 0.48)',
  },
};

export function isEggRarity(value: string): value is EggRarity {
  return (EGG_RARITIES as readonly string[]).includes(value);
}

export function eggRarityLook(rarity: string): EggRarityLook {
  return isEggRarity(rarity) ? EGG_RARITY_PALETTE[rarity] : EGG_RARITY_PALETTE.common;
}
