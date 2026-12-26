import { readFileSync } from 'fs';
import { resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { CompanionCollectibleCard, nextCollectibleExpanded } from '../CompanionCollectibleCard';
import { CompanionCampCareActions } from '../CompanionCampCareActions';
import { CompanionInspectModal } from '../CompanionInspectModal';
import {
  CLOSED_INSPECT_MODAL,
  PROVENANCE_LABEL,
  colorRegionSwatches,
  formatEditionSerial,
  reduceInspectModal,
  resolveCollectibleRarity,
  type CollectibleCompanion,
} from '../companionCollectible';

const sample: CollectibleCompanion = {
  uuid: '11111111-2222-3333-4444-555555555555',
  species: 'dodo',
  name: 'Pip',
  life_stage: 'adult',
  display_life_stage: 'adult',
  rarity: 'rare',
  diet: 'herbivore',
  imprint_level: 42,
  color_regions: {
    R0: { name: 'Body', color_id: 33, color_name: 'Medium Brown', hex: '#8B4513' },
    R1: { name: 'Beak', color_id: 32, color_name: 'Light Tan', hex: '#D2B48C' },
    R2: { name: 'Forehead, Neck and Feet', color_id: 41, color_name: 'Dark Grey', hex: '#696969' },
    R3: { name: 'Face', color_id: 37, color_name: 'Pale Beige', hex: '#F5F5DC' },
    R4: { name: 'Head', color_id: 30, color_name: 'Light Purple', hex: '#D8BFD8' },
    R5: { name: 'Wings and Patterning', color_id: 77, color_name: 'Dark Brown', hex: '#5C4033' },
  },
  care_state: { hunger: 0.8, energy: 0.6, morale: 0.9, cleanliness: 0.7 },
  maturation_progress: 1,
  base_stats: { health: 120, stamina: 80 },
  mutated_stats: {},
  generation: 1,
  origin_type: 'hatch',
};

describe('collectible serial and rarity helpers', () => {
  it('formats numeric ids and hashes UUIDs into a stable edition serial', () => {
    expect(formatEditionSerial(1)).toBe('#0001');
    expect(formatEditionSerial('27')).toBe('#0027');
    expect(formatEditionSerial(sample.uuid)).toBe(formatEditionSerial(sample.uuid));
    expect(formatEditionSerial(sample.uuid)).toMatch(/^#\d{4}$/);
    expect(formatEditionSerial(null, 2)).toBe('#0003');
  });

  it('maps known rarities and falls back from stage data', () => {
    expect(resolveCollectibleRarity('mythic').label).toBe('Mythic');
    expect(resolveCollectibleRarity('EPIC').key).toBe('epic');
    expect(resolveCollectibleRarity('unknown', 'adult').key).toBe('uncommon');
    expect(resolveCollectibleRarity('', 'baby').key).toBe('common');
  });

  it('uses a crisp blue Rare look and a vivid magenta Epic look', () => {
    const rare = resolveCollectibleRarity('rare');
    const epic = resolveCollectibleRarity('epic');
    expect(rare.frame).toBe('#3D8BFF');
    expect(rare.glow).toContain('61, 139, 255');
    expect(rare.ink).toBe('#D7E8FF');
    expect(epic.frame).toBe('#E23CFF');
    expect(epic.glow).toContain('226, 60, 255');
    expect(epic.ink).toBe('#FFD4FF');
    expect(rare.frame).not.toBe(epic.frame);
    expect(resolveCollectibleRarity('legendary').frame).not.toBe(rare.frame);
    expect(resolveCollectibleRarity('mythic').frame).not.toBe(epic.frame);
  });
});

describe('color region swatches', () => {
  it('always returns R0 through R5 from live palette data', () => {
    const swatches = colorRegionSwatches(sample);
    expect(swatches.map((swatch) => swatch.id)).toEqual(['R0', 'R1', 'R2', 'R3', 'R4', 'R5']);
    expect(swatches[0].hex).toBe('#8B4513');
    expect(swatches[0].tooltip).toContain('R0');
    expect(swatches[0].tooltip).toContain('Body');
  });

  it('fills missing regions with species-appropriate fallbacks', () => {
    const swatches = colorRegionSwatches({ ...sample, color_regions: {} });
    expect(swatches).toHaveLength(6);
    expect(swatches[0].hex).toBe('#8B4513');
    expect(swatches[1].tooltip).toContain('Beak');
  });
});

describe('collectible card rendering', () => {
  it('renders serial, rarity, portrait chips, swatches, and actions', () => {
    const html = renderToStaticMarkup(
      <CompanionCollectibleCard companion={sample} rosterIndex={0} active equippedGear={['gear_dodo_satchel']} />,
    );
    expect(html).toContain(formatEditionSerial(sample.uuid));
    expect(html).toContain('Rare');
    expect(html).toContain('Active');
    expect(html).toContain('Pip');
    expect(html).toMatch(/aria-label="(Male|Female)"/);
    expect(html).toMatch(/[♂♀]/);
    expect(html).toContain('Lv 42');
    expect(html).toContain('Adult');
    expect(html).toContain('R0 Body');
    expect(html).toContain('Forage Satchel');
    expect(html).toContain('Inspect');
    expect(html).toContain('Feed');
    expect(html).toContain('Gear / Equip');
    expect(html).toContain('Health');
    expect(html).toContain('Stamina');
    expect(html).toContain('Oxygen');
    expect(html).toContain('Food');
    expect(html).toContain('Water');
    expect(html).toContain('Weight');
    expect(html).toContain('Melee Damage');
    expect(html).toContain('Movement Speed');
    expect(html).toContain('Fortitude');
    expect(html).toContain('Crafting Skill');
    expect(html).toContain('Torpidity');
    expect(html).toContain('Imprint');
    expect(html).toContain('Maturity');
    expect(html).toContain('XP');
    expect(html).not.toContain('Morale');
    expect(html).not.toContain('Cleanliness');
    expect(html).not.toContain('Joy ');
    expect(html).toContain('data-rarity="rare"');
    expect(html).toContain('--card-rarity:#3D8BFF');
  });

  it('paints Epic cards with the magenta rarity tokens', () => {
    const html = renderToStaticMarkup(
      <CompanionCollectibleCard companion={{ ...sample, rarity: 'epic', name: 'Vexa' }} rosterIndex={1} />,
    );
    expect(html).toContain('Epic');
    expect(html).toContain('data-rarity="epic"');
    expect(html).toContain('--card-rarity:#E23CFF');
  });

  it('renders compact Camp cards collapsed by default with aria-expanded false', () => {
    const html = renderToStaticMarkup(
      <CompanionCollectibleCard
        companion={sample}
        rosterIndex={0}
        active
        layout="compact"
        expandable
        expanded={false}
      />,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('data-layout="compact"');
    expect(html).toContain('data-expanded="false"');
    expect(html).toContain('is-collapsed');
    expect(html).toContain(formatEditionSerial(sample.uuid));
    expect(html).toContain('Rare');
    expect(html).toContain('Active');
    expect(html).toContain('Pip');
    expect(html).toMatch(/aria-label="(Male|Female)"/);
    expect(html).toMatch(/[♂♀]/);
    expect(html).toContain('Lv 42');
    expect(html).toContain('R0 Body');
    expect(html).toContain('Expand Pip');
    expect(html).not.toContain('In Habitat');
    expect(html).toContain('HP ');
    expect(html).toContain('Food ');
    expect(html).not.toContain('Inspect');
    expect(html).not.toContain('Feed');
    expect(html).not.toContain('Morale');
    expect(html).not.toContain('Cleanliness');
  });

  it('expands compact cards in place and toggles aria-expanded', () => {
    expect(nextCollectibleExpanded(false)).toBe(true);
    expect(nextCollectibleExpanded(true)).toBe(false);
    const html = renderToStaticMarkup(
      <CompanionCollectibleCard
        companion={sample}
        rosterIndex={0}
        layout="compact"
        expandable
        expanded
      />,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('data-expanded="true"');
    expect(html).toContain('is-expanded');
    expect(html).toContain('Inspect');
    expect(html).toContain('Feed');
    expect(html).toContain('Set Active');
    expect(html).toContain('Gear / Equip');
    expect(html).toContain('Collapse Pip');
    const habitatHtml = renderToStaticMarkup(
      <CompanionCollectibleCard
        companion={sample}
        rosterIndex={0}
        layout="compact"
        expandable
        expanded={false}
        inHabitat
        onToggleHabitat={() => undefined}
      />,
    );
    expect(habitatHtml).toContain('In Habitat');
    expect(habitatHtml).toContain('data-in-habitat="true"');
    expect(habitatHtml).toContain('aria-pressed="true"');
    expect(habitatHtml).toContain('Remove Pip from habitat');
    expect(html).toContain('Health');
    expect(html).toContain('Torpidity');
    expect(html).toContain('Imprint');
    expect(html).toContain('Maturity');
    expect(html).toContain('Level 42');
    expect(html).not.toContain('Morale');
    expect(html).not.toContain('Cleanliness');
    expect(html).not.toContain('Hunger');
  });
});

describe('inspect modal open and close', () => {
  it('opens and closes through the inspect reducer, including Escape and backdrop', () => {
    const opened = reduceInspectModal(CLOSED_INSPECT_MODAL, { type: 'open', uuid: sample.uuid });
    expect(opened).toEqual({ open: true, uuid: sample.uuid });
    expect(reduceInspectModal(opened, { type: 'escape' })).toEqual(CLOSED_INSPECT_MODAL);
    expect(reduceInspectModal(opened, { type: 'backdrop' })).toEqual(CLOSED_INSPECT_MODAL);
    expect(reduceInspectModal(opened, { type: 'close' })).toEqual(CLOSED_INSPECT_MODAL);
  });

  it('renders the showcase modal with provenance and hides it when closed', () => {
    const closed = renderToStaticMarkup(
      <CompanionInspectModal companion={sample} open={false} onClose={() => undefined} />,
    );
    expect(closed).toBe('');

    const opened = renderToStaticMarkup(
      <CompanionInspectModal companion={sample} open rosterIndex={0} onClose={() => undefined} />,
    );
    expect(opened).toContain('role="dialog"');
    expect(opened).toContain(PROVENANCE_LABEL);
    expect(opened).toContain(formatEditionSerial(sample.uuid));
    expect(opened).toMatch(/aria-label="(Male|Female)"/);
    expect(opened).toMatch(/[♂♀]/);
    expect(opened).toContain('Sex');
    expect(opened).toContain('R0 Body');
    expect(opened).toContain('data-rarity="rare"');
    expect(opened).toContain('--card-rarity:#3D8BFF');
    expect(opened).toContain('Health');
    expect(opened).toContain('Melee Damage');
    expect(opened).toContain('Crafting Skill');
    expect(opened).toContain('Imprint');
    expect(opened).toContain('Maturity');
    expect(opened).toContain('NFT Metadata');
    expect(opened).not.toContain('Morale');
    expect(opened).not.toContain('Cleanliness');
    expect(opened).not.toContain('Hunger');
    expect(opened).toContain('Feed');
    expect(opened).not.toContain('Care / Feed');
    expect(opened).not.toContain('Happiness');
    expect(opened).not.toMatch(/0x[a-fA-F0-9]{8,}/);
    expect(opened.toLowerCase()).not.toContain('transaction');
    expect(opened.toLowerCase()).not.toContain('minted');
  });
});

describe('camp and nursery wiring', () => {
  const srcRoot = resolve(__dirname, '../../..');

  it('uses the shared collectible card in Camp roster and Nursery', () => {
    const camp = readFileSync(resolve(srcRoot, 'views/CampView.tsx'), 'utf8');
    const nursery = readFileSync(resolve(srcRoot, 'views/NurseryView.tsx'), 'utf8');
    const hatchery = readFileSync(resolve(srcRoot, 'views/HatcheryView.tsx'), 'utf8');
    expect(camp).toContain('CompanionCollectibleCard');
    expect(camp).toContain('data-camp-viewport="roster"');
    expect(camp).toContain('camp-roster-section');
    expect(camp).toContain('layout="compact"');
    expect(camp).toContain('expandable');
    expect(camp).toContain('inHabitat=');
    expect(camp).toContain('onToggleHabitat');
    expect(camp).toContain('companions={habitatCompanions}');
    expect(camp).not.toContain('stats-panel');
    expect(camp).not.toContain('care-meters');
    expect(camp).not.toContain('companion-care-panel');
    expect(camp).not.toContain('sponge');
    expect(camp).not.toContain('care_kit');
    expect(camp).not.toContain('Care Kit');
    expect(nursery).toContain('CompanionCollectibleCard');
    expect(nursery).toContain('CompanionInspectModal');
    expect(nursery).toContain('CompanionNurseryCareActions');
    expect(nursery).toContain('layout="compact"');
    expect(nursery).toContain('expandable');
    expect(nursery).toContain('data-nursery-card');
    expect(nursery).not.toContain('stats-panel');
    expect(nursery).not.toContain('care-meters');
    expect(nursery).not.toContain('companion-care-panel');
    expect(nursery).not.toContain('Morale');
    expect(nursery).not.toContain('Cleanliness');
    expect(hatchery).not.toContain('stats-panel');
    expect(hatchery).not.toContain('care-meters');
    expect(hatchery).not.toContain('companion-care-panel');
  });

  it('renders Camp care actions without Clean or Care Kit', () => {
    const html = renderToStaticMarkup(
      <CompanionCollectibleCard
        companion={sample}
        rosterIndex={0}
        layout="compact"
        expandable
        expanded
        careSlot={(
          <CompanionCampCareActions
            companion={sample}
            loading={false}
            onExpedition={false}
            feeds={[{ item_id: 'berries', name: 'Berries', quantity: 2 }]}
            elixirQty={1}
            elixirUsed={false}
            showFeedMenu={false}
            confirmElixir={false}
            locked={false}
            shardAmount={40}
            onToggleFeed={() => undefined}
            onUseItem={() => undefined}
            onFreeAction={() => undefined}
            onConfirmElixir={() => undefined}
            onCancelElixir={() => undefined}
            onBuyFeed={() => undefined}
            onRename={() => undefined}
            onToggleLock={() => undefined}
            onRelease={() => undefined}
          />
        )}
      />,
    );
    expect(html).toContain('data-camp-care');
    expect(html).toContain('Feed');
    expect(html).toContain('Imprint');
    expect(html).toContain('Elixir');
    expect(html).toContain('Rest');
    expect(html).toContain('Rename');
    expect(html).toContain('Release / Burn Card');
    expect(html).not.toContain('Clean');
    expect(html).not.toContain('Sponge');
    expect(html).not.toContain('Care Kit');
    expect(html).not.toContain('Care / Feed');
  });
});
