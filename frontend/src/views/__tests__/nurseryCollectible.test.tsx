import { readFileSync } from 'fs';
import { resolve } from 'path';
import { renderToStaticMarkup } from 'react-dom/server';
import { CompanionCollectibleCard } from '../../components/companions/CompanionCollectibleCard';
import { CompanionInspectModal } from '../../components/companions/CompanionInspectModal';
import { CompanionNurseryCareActions } from '../../components/companions/CompanionNurseryCareActions';
import {
  formatEditionSerial,
  type CollectibleCompanion,
} from '../../components/companions/companionCollectible';

const nurseryBaby: CollectibleCompanion = {
  uuid: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
  species: 'parasaur',
  name: 'Nia',
  life_stage: 'baby',
  display_life_stage: 'baby',
  rarity: 'epic',
  diet: 'herbivore',
  imprint_level: 18,
  color_regions: {
    R0: { name: 'Body', color_id: 33, color_name: 'Medium Brown', hex: '#8B4513' },
    R1: { name: 'Crest', color_id: 32, color_name: 'Light Tan', hex: '#D2B48C' },
    R2: { name: 'Face', color_id: 41, color_name: 'Dark Grey', hex: '#696969' },
    R3: { name: 'Limbs', color_id: 37, color_name: 'Pale Beige', hex: '#F5F5DC' },
    R4: { name: 'Pattern', color_id: 30, color_name: 'Light Purple', hex: '#D8BFD8' },
    R5: { name: 'Accent', color_id: 77, color_name: 'Dark Brown', hex: '#5C4033' },
  },
  care_state: { hunger: 0.7, energy: 0.8, morale: 0.6, cleanliness: 0.5 },
  maturation_progress: 0.22,
  base_stats: { health: 90, stamina: 70 },
  mutated_stats: {},
  generation: 1,
  origin_type: 'hatch',
};

const careSlot = (
  <CompanionNurseryCareActions
    companion={nurseryBaby}
    loading={false}
    onExpedition={false}
    feeds={[{ item_id: 'berries', name: 'Berries', quantity: 3 }]}
    elixirQty={1}
    elixirUsed={false}
    showFeedMenu={false}
    confirmElixir={false}
    locked={false}
    shardAmount={75}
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
);

describe('nursery expandable collectible cards', () => {
  it('keeps collapsed Nursery cards compact without legacy care meters', () => {
    const html = renderToStaticMarkup(
      <CompanionCollectibleCard
        companion={nurseryBaby}
        rosterIndex={0}
        layout="compact"
        expandable
        expanded={false}
      />,
    );
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain('is-collapsed');
    expect(html).toContain(formatEditionSerial(nurseryBaby.uuid));
    expect(html).toContain('Epic');
    expect(html).toContain('--card-rarity:#E23CFF');
    expect(html).toContain('Nia');
    expect(html).toMatch(/aria-label="(Male|Female)"/);
    expect(html).toMatch(/[♂♀]/);
    expect(html).toContain('R0 Body');
    expect(html).not.toContain('Inspect');
    expect(html).not.toContain('Morale');
    expect(html).not.toContain('Cleanliness');
    expect(html).not.toContain('Hunger');
    expect(html).not.toContain('stats-panel');
  });

  it('expands a Nursery card with the 11 ARK attributes, imprint, maturity, level, and care actions', () => {
    const html = renderToStaticMarkup(
      <CompanionCollectibleCard
        companion={nurseryBaby}
        rosterIndex={0}
        layout="compact"
        expandable
        expanded
        careSlot={careSlot}
      />,
    );
    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('is-expanded');
    expect(html).toMatch(/aria-label="(Male|Female)"/);
    expect(html).toMatch(/[♂♀]/);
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
    expect(html).toContain('18%');
    expect(html).toContain('Maturity');
    expect(html).toContain('22%');
    expect(html).toMatch(/Level \d+/);
    expect(html).toContain('XP');
    expect(html).toContain('Feed');
    expect(html).toContain('Imprint');
    expect(html).toContain('Rest');
    expect(html).toContain('Elixir');
    expect(html).toContain('Rename');
    expect(html).toContain('Release / Burn Card');
    expect(html).not.toContain('Clean');
    expect(html).not.toContain('Sponge');
    expect(html).not.toContain('Care Kit');
    expect(html).toContain('data-nursery-care');
    expect(html).toContain('Inspect');
    expect(html).not.toContain('Morale');
    expect(html).not.toContain('Cleanliness');
    expect(html).not.toContain('Hunger');
    expect(html).not.toContain('stats-panel');
    expect(html).not.toContain('care-meters');
  });

  it('opens Inspect with the ARK sheet and NFT metadata controls', () => {
    const html = renderToStaticMarkup(
      <CompanionInspectModal companion={nurseryBaby} open rosterIndex={0} onClose={() => undefined} />,
    );
    expect(html).toContain('role="dialog"');
    expect(html).toContain('Nia');
    expect(html).toMatch(/aria-label="(Male|Female)"/);
    expect(html).toMatch(/[♂♀]/);
    expect(html).toContain('Health');
    expect(html).toContain('Torpidity');
    expect(html).toContain('Imprint');
    expect(html).toContain('Maturity');
    expect(html).toContain('NFT Metadata');
    expect(html).not.toContain('Morale');
    expect(html).not.toContain('Cleanliness');
  });

  it('wires NurseryView to the shared expandable card pattern', () => {
    const nursery = readFileSync(resolve(__dirname, '../NurseryView.tsx'), 'utf8');
    expect(nursery).toContain('layout="compact"');
    expect(nursery).toContain('expandable');
    expect(nursery).toContain('CompanionNurseryCareActions');
    expect(nursery).toContain('imprint_elixir');
    expect(nursery).not.toContain('care_kit');
    expect(nursery).not.toContain('sponge');
    expect(nursery).toContain('Feed, imprint, and rest your young companions.');
    expect(nursery).not.toContain('stats-panel');
    expect(nursery).not.toContain('care-meters');
    expect(nursery).not.toContain('companion-care-panel');
  });
});
