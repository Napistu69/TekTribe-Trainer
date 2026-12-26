import {
  CORE_ATTRIBUTE_KEYS,
  NFT_EDITION,
  buildCompanionNftMetadata,
  deriveCompanionExperience,
  isChargeCompanion,
  isMechanicalCompanion,
  levelFromExperience,
  resolveCompanionAttributes,
  resolveCompanionProgression,
  resolveCompanionSex,
  xpRequiredToAdvance,
} from '../companionAttributes';
import type { CollectibleCompanion } from '../../components/companions/companionCollectible';

const dodo: CollectibleCompanion = {
  uuid: '11111111-2222-3333-4444-555555555555',
  species: 'dodo',
  name: 'Pip',
  life_stage: 'adult',
  display_life_stage: 'adult',
  rarity: 'rare',
  diet: 'herbivore',
  imprint_level: 42,
  maturation_progress: 1,
  care_state: { hunger: 0.8, energy: 0.6, morale: 0.9, cleanliness: 0.7 },
  base_stats: { health: 120, stamina: 80, speed: 55, strength: 40 },
  mutated_stats: {},
  generation: 2,
  origin_type: 'hatch',
  color_regions: {
    R0: { name: 'Body', color_id: 33, color_name: 'Medium Brown', hex: '#8B4513' },
    R1: { name: 'Beak', color_id: 32, color_name: 'Light Tan', hex: '#D2B48C' },
    R2: { name: 'Forehead, Neck and Feet', color_id: 41, color_name: 'Dark Grey', hex: '#696969' },
    R3: { name: 'Face', color_id: 37, color_name: 'Pale Beige', hex: '#F5F5DC' },
    R4: { name: 'Head', color_id: 30, color_name: 'Light Purple', hex: '#D8BFD8' },
    R5: { name: 'Wings and Patterning', color_id: 77, color_name: 'Dark Brown', hex: '#5C4033' },
  },
};

function attr(companion: CollectibleCompanion, key: string) {
  return resolveCompanionAttributes(companion).attributes.find((entry) => entry.key === key);
}

describe('ARK companion attribute resolver', () => {
  it('always resolves the 11 core ARK attributes', () => {
    const sheet = resolveCompanionAttributes(dodo);
    expect(sheet.attributes.filter((entry) => (CORE_ATTRIBUTE_KEYS as readonly string[]).includes(entry.key)).map((entry) => entry.traitType)).toEqual([
      'Health',
      'Stamina',
      'Oxygen',
      'Food',
      'Water',
      'Weight',
      'Melee Damage',
      'Movement Speed',
      'Fortitude',
      'Crafting Skill',
      'Torpidity',
    ]);
    expect(sheet.charge).toBe(false);
    expect(sheet.mechanical).toBe(false);
    expect(sheet.attributes.some((entry) => entry.key === 'charge_capacity')).toBe(false);
    expect(sheet.attributes.some((entry) => entry.key === 'energy')).toBe(false);
  });

  it('adds Charge and Mechanical/Tek attributes only for those species', () => {
    expect(isChargeCompanion('bulbdog')).toBe(true);
    expect(isMechanicalCompanion('tek_rex')).toBe(true);
    const charge = resolveCompanionAttributes({ ...dodo, species: 'shinehorn', uuid: 'charge-uuid' });
    expect(charge.attributes.map((entry) => entry.traitType)).toEqual(expect.arrayContaining([
      'Charge Capacity',
      'Charge Regeneration',
      'Charge Emission Range',
    ]));
    const tek = resolveCompanionAttributes({ ...dodo, species: 'enforcer', uuid: 'tek-uuid' });
    expect(tek.attributes.some((entry) => entry.traitType === 'Energy')).toBe(true);
    expect(tek.attributes.some((entry) => entry.traitType === 'Charge Capacity')).toBe(false);
  });

  it('lets mutated_stats override matching base_stats and aliases', () => {
    const sheetCompanion: CollectibleCompanion = {
      ...dodo,
      base_stats: { health: 100, hp: 90, stamina: 70, melee: 110, speed: 80, torpor: 40 },
      mutated_stats: { health: 140, oxygen: 175, movement_speed: 125 },
    };
    expect(attr(sheetCompanion, 'health')?.value).toBe(140);
    expect(attr(sheetCompanion, 'stamina')?.value).toBe(70);
    expect(attr(sheetCompanion, 'oxygen')?.value).toBe(175);
    expect(attr(sheetCompanion, 'melee_damage')?.value).toBe(110);
    expect(attr(sheetCompanion, 'movement_speed')?.value).toBe(125);
    expect(attr(sheetCompanion, 'torpidity')?.value).toBe(40);
  });

  it('adds training increments stored below the base total', () => {
    const trained: CollectibleCompanion = {
      ...dodo,
      base_stats: { speed: 50, health: 60 },
      mutated_stats: { speed: 2.5 },
    };
    expect(attr(trained, 'movement_speed')?.value).toBe(52.5);
    expect(attr(trained, 'health')?.value).toBe(60);
  });

  it('maps care_state.hunger onto Food when the API does not provide Food', () => {
    const hungry = resolveCompanionAttributes({
      ...dodo,
      base_stats: { health: 60, stamina: 60 },
      care_state: { hunger: 0.5, energy: 1, morale: 1, cleanliness: 1 },
    });
    const fed = resolveCompanionAttributes({
      ...dodo,
      base_stats: { health: 60, stamina: 60 },
      care_state: { hunger: 1, energy: 1, morale: 1, cleanliness: 1 },
    });
    const hungryFood = hungry.attributes.find((entry) => entry.key === 'food')?.value ?? 0;
    const fedFood = fed.attributes.find((entry) => entry.key === 'food')?.value ?? 0;
    expect(fedFood).toBeGreaterThan(hungryFood);
    expect(hungryFood / fedFood).toBeCloseTo(0.5, 1);
  });

  it('seeds missing attributes deterministically from uuid, species, level, and rarity', () => {
    const first = resolveCompanionAttributes({ ...dodo, base_stats: {}, mutated_stats: {} });
    const second = resolveCompanionAttributes({ ...dodo, base_stats: {}, mutated_stats: {} });
    const other = resolveCompanionAttributes({
      ...dodo,
      uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      base_stats: {},
      mutated_stats: {},
    });
    expect(first.attributes.map((entry) => entry.value)).toEqual(second.attributes.map((entry) => entry.value));
    expect(first.attributes.find((entry) => entry.key === 'oxygen')?.value)
      .not.toBe(other.attributes.find((entry) => entry.key === 'oxygen')?.value);
    const melee = first.attributes.find((entry) => entry.key === 'melee_damage')?.value ?? 0;
    const craft = first.attributes.find((entry) => entry.key === 'crafting_skill')?.value ?? 0;
    expect(melee).toBeGreaterThan(90);
    expect(melee).toBeLessThan(120);
    expect(craft).toBeGreaterThan(90);
    expect(craft).toBeLessThan(120);
    const raptor = resolveCompanionAttributes({ ...dodo, species: 'raptor', base_stats: {}, mutated_stats: {} });
    expect(raptor.attributes.find((entry) => entry.key === 'health')?.value)
      .not.toBe(first.attributes.find((entry) => entry.key === 'health')?.value);
  });

  it('gives Rex apex-predator Health, Melee, Weight, and Torpidity baselines', () => {
    const rex = resolveCompanionAttributes({
      ...dodo,
      uuid: 'rex-apex-uuid',
      species: 'rex',
      rarity: 'common',
      imprint_level: 1,
      base_stats: {},
      mutated_stats: {},
    });
    const ankylo = resolveCompanionAttributes({
      ...dodo,
      uuid: 'rex-apex-uuid',
      species: 'ankylo',
      rarity: 'common',
      imprint_level: 1,
      base_stats: {},
      mutated_stats: {},
    });
    const health = rex.attributes.find((entry) => entry.key === 'health')?.value ?? 0;
    const melee = rex.attributes.find((entry) => entry.key === 'melee_damage')?.value ?? 0;
    const weight = rex.attributes.find((entry) => entry.key === 'weight')?.value ?? 0;
    const torpor = rex.attributes.find((entry) => entry.key === 'torpidity')?.value ?? 0;
    expect(health).toBeGreaterThan(ankylo.attributes.find((entry) => entry.key === 'health')?.value ?? 0);
    expect(melee).toBeGreaterThan(ankylo.attributes.find((entry) => entry.key === 'melee_damage')?.value ?? 0);
    expect(weight).toBeGreaterThan(ankylo.attributes.find((entry) => entry.key === 'weight')?.value ?? 0);
    expect(torpor).toBeGreaterThan(ankylo.attributes.find((entry) => entry.key === 'torpidity')?.value ?? 0);
    expect(health).toBeGreaterThan(240);
    expect(melee).toBeGreaterThan(110);
    expect(weight).toBeGreaterThan(450);
    expect(torpor).toBeGreaterThan(800);

    const aliased = resolveCompanionAttributes({
      ...dodo,
      uuid: 'rex-apex-uuid',
      species: 't_rex',
      rarity: 'common',
      imprint_level: 1,
      base_stats: {},
      mutated_stats: {},
    });
    expect(aliased.attributes.find((entry) => entry.key === 'health')?.value).toBe(health);
    expect(aliased.attributes.find((entry) => entry.key === 'weight')?.value).toBe(weight);
  });
});

describe('XP progression, imprint, and maturity', () => {
  it('derives a stable starting XP that lands on the imprint-matched level', () => {
    const xp = deriveCompanionExperience(dodo);
    expect(deriveCompanionExperience(dodo)).toBe(xp);
    expect(levelFromExperience(xp)).toBe(42);
    const progression = resolveCompanionProgression(dodo);
    expect(progression.level).toBe(42);
    expect(progression.imprintPercent).toBe(42);
    expect(progression.maturityPercent).toBe(100);
    expect(progression.xpForNextLevel).toBe(xpRequiredToAdvance(42));
    expect(progression.xpProgress).toBeGreaterThanOrEqual(0);
    expect(progression.xpProgress).toBeLessThan(1);
  });

  it('prefers a payload xp/experience field when present', () => {
    const withXp = resolveCompanionProgression({ ...dodo, xp: 0 });
    expect(withXp.experience).toBe(0);
    expect(withXp.level).toBe(1);
    const withExperience = resolveCompanionProgression({ ...dodo, experience: 12 });
    expect(withExperience.experience).toBe(12);
  });
});

describe('companion sex resolver', () => {
  it('prefers payload sex, gender, or biological_sex and otherwise hashes uuid stably', () => {
    expect(resolveCompanionSex({ ...dodo, sex: 'female' })).toBe('Female');
    expect(resolveCompanionSex({ ...dodo, gender: 'Male' })).toBe('Male');
    expect(resolveCompanionSex({ ...dodo, biological_sex: 'female' })).toBe('Female');
    expect(resolveCompanionSex({ ...dodo, origin_metadata: { _biological_sex: 'male' } })).toBe('Male');
    const hashed = resolveCompanionSex(dodo);
    expect(hashed === 'Male' || hashed === 'Female').toBe(true);
    expect(resolveCompanionSex(dodo)).toBe(hashed);
    expect(resolveCompanionSex({ ...dodo, uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' })).toBe(
      resolveCompanionSex({ ...dodo, uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' }),
    );
  });
});

describe('ERC-721 / Metaplex companion metadata', () => {
  it('builds canonical off-chain metadata with ARK attributes, imprint, maturity, level, and XP', () => {
    const metadata = buildCompanionNftMetadata(dodo, 0);
    expect(metadata.edition).toBe(NFT_EDITION);
    expect(metadata.edition).toContain('Off-Chain (Chain-Ready)');
    expect(metadata.properties.uuid).toBe(dodo.uuid);
    expect(metadata.properties.species).toBe('dodo');
    expect(metadata.properties.rarity).toBe('Rare');
    expect(metadata.properties.sex).toBe(resolveCompanionSex(dodo));
    expect(metadata.attributes.find((entry) => entry.trait_type === 'Sex')?.value).toBe(resolveCompanionSex(dodo));
    expect(metadata.properties.generation).toBe(2);
    expect(metadata.properties.color_regions.R0).toBe('Medium Brown');
    const traitTypes = metadata.attributes.map((entry) => entry.trait_type);
    expect(traitTypes).toEqual(expect.arrayContaining([
      'Health',
      'Stamina',
      'Oxygen',
      'Food',
      'Water',
      'Weight',
      'Melee Damage',
      'Movement Speed',
      'Fortitude',
      'Crafting Skill',
      'Torpidity',
      'Level',
      'Experience',
      'Imprint',
      'Maturity',
      'Species',
      'Rarity',
      'Sex',
      'Generation',
      'R0',
      'R5',
    ]));
    expect(traitTypes).not.toContain('Morale');
    expect(traitTypes).not.toContain('Cleanliness');
    expect(traitTypes).not.toContain('Hunger');
    const melee = metadata.attributes.find((entry) => entry.trait_type === 'Melee Damage');
    const speed = metadata.attributes.find((entry) => entry.trait_type === 'Movement Speed');
    const craft = metadata.attributes.find((entry) => entry.trait_type === 'Crafting Skill');
    expect(melee?.display_type).toBe('boost_percentage');
    expect(speed?.display_type).toBe('boost_percentage');
    expect(craft?.display_type).toBe('boost_percentage');
    expect(metadata.attributes.find((entry) => entry.trait_type === 'Health')?.display_type).toBe('number');
    expect(JSON.stringify(metadata)).not.toMatch(/0x[a-fA-F0-9]{8,}/);
  });
});
