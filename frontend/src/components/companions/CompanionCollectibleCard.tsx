import { useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import {
  colorRegionSwatches,
  companionDisplayName,
  companionImage,
  companionStage,
  equippedGearLabel,
  formatEditionSerial,
  isFieldCompanionSpecies,
  resolveCollectibleRarity,
  titleCase,
  type CollectibleCompanion,
} from './companionCollectible';
import {
  companionGlanceStats,
  resolveCompanionProgression,
} from '../../lib/companionAttributes';
import {
  CompanionAttributeSheet,
  CompanionImprintMaturity,
  CompanionXpBar,
} from './CompanionAttributeSheet';
import { CompanionSexBadge } from './CompanionSexBadge';
import './companionCollectible.css';

export type CompanionCollectibleLayout = 'full' | 'compact';

export interface CompanionCollectibleCardProps {
  companion: CollectibleCompanion;
  rosterIndex?: number;
  selected?: boolean;
  active?: boolean;
  equippedGear?: string[];
  showcase?: boolean;
  careDisabled?: boolean;
  layout?: CompanionCollectibleLayout;
  expandable?: boolean;
  expanded?: boolean;
  defaultExpanded?: boolean;
  careSlot?: ReactNode;
  inHabitat?: boolean;
  onToggleHabitat?: () => void;
  onInspect?: (companion: CollectibleCompanion) => void;
  onSetActive?: (companion: CollectibleCompanion) => void;
  onCare?: (companion: CollectibleCompanion) => void;
  onTrain?: (companion: CollectibleCompanion) => void;
  onGear?: (companion: CollectibleCompanion) => void;
  onToggleExpand?: (companion: CollectibleCompanion, expanded: boolean) => void;
}

export function nextCollectibleExpanded(current: boolean): boolean {
  return !current;
}

export function CompanionCollectibleCard({
  companion,
  rosterIndex = 0,
  selected = false,
  active = false,
  equippedGear,
  showcase = false,
  careDisabled = false,
  layout = 'full',
  expandable = false,
  expanded,
  defaultExpanded,
  careSlot,
  inHabitat = false,
  onToggleHabitat,
  onInspect,
  onSetActive,
  onCare,
  onTrain,
  onGear,
  onToggleExpand,
}: CompanionCollectibleCardProps) {
  const compact = layout === 'compact' && !showcase;
  const canExpand = compact && expandable;
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(
    defaultExpanded ?? (!compact || !expandable),
  );
  const isExpanded = canExpand ? (expanded ?? uncontrolledExpanded) : true;
  const rarity = resolveCollectibleRarity(companion.rarity, companion.life_stage);
  const serial = formatEditionSerial(companion.uuid, rosterIndex);
  const swatches = colorRegionSwatches(companion);
  const gear = equippedGearLabel(companion.species, equippedGear);
  const canField = isFieldCompanionSpecies(companion.species);
  const progression = resolveCompanionProgression(companion);
  const glance = companionGlanceStats(companion);
  const style = {
    '--card-rarity': rarity.frame,
    '--card-glow': rarity.glow,
    '--card-ink': rarity.ink,
    '--card-metal': rarity.metal,
  } as CSSProperties;

  const inspect = () => onInspect?.(companion);

  const toggleExpand = () => {
    if (!canExpand) return;
    const next = nextCollectibleExpanded(isExpanded);
    if (expanded === undefined) setUncontrolledExpanded(next);
    onToggleExpand?.(companion, next);
  };

  const onCardActivate = () => {
    if (showcase) return;
    if (canExpand) {
      toggleExpand();
      return;
    }
    inspect();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (showcase) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onCardActivate();
    }
  };

  const stop = (event: MouseEvent) => {
    event.stopPropagation();
  };

  return (
    <article
      className={[
        'companion-collectible',
        selected ? 'is-selected' : '',
        showcase ? 'is-showcase' : '',
        compact ? 'is-compact' : '',
        compact && isExpanded ? 'is-expanded' : '',
        compact && !isExpanded ? 'is-collapsed' : '',
      ].filter(Boolean).join(' ')}
      style={style}
      data-rarity={rarity.key}
      data-serial={serial}
      data-layout={compact ? 'compact' : 'full'}
      data-expanded={isExpanded ? 'true' : 'false'}
      tabIndex={showcase ? -1 : 0}
      aria-expanded={canExpand ? isExpanded : undefined}
      aria-label={`${companionDisplayName(companion)} collectible card ${serial}`}
      onClick={showcase ? undefined : onCardActivate}
      onKeyDown={onKeyDown}
    >
      <div className="companion-collectible-foil" aria-hidden="true" />
      <header className="companion-collectible-header">
        <span className="companion-edition-pill">{serial}</span>
        <span className="companion-rarity-badge">{rarity.label}</span>
        <CompanionSexBadge companion={companion} />
        {active && <span className="companion-active-pill">Active</span>}
        {onToggleHabitat && (
          <button
            type="button"
            className={`companion-habitat-toggle${inHabitat ? ' is-on' : ''}`}
            aria-pressed={inHabitat}
            aria-label={inHabitat
              ? `Remove ${companionDisplayName(companion)} from habitat`
              : `Place ${companionDisplayName(companion)} in habitat`}
            data-in-habitat={inHabitat ? 'true' : 'false'}
            onClick={(event) => {
              stop(event);
              onToggleHabitat();
            }}
          >
            In Habitat
          </button>
        )}
        {canExpand && (
          <button
            type="button"
            className="companion-expand-toggle"
            aria-expanded={isExpanded}
            aria-label={isExpanded ? `Collapse ${companionDisplayName(companion)}` : `Expand ${companionDisplayName(companion)}`}
            onClick={(event) => {
              stop(event);
              toggleExpand();
            }}
          >
            <span aria-hidden="true">{isExpanded ? '▴' : '▾'}</span>
          </button>
        )}
      </header>
      <h3 className="companion-collectible-name">{companionDisplayName(companion)}</h3>
      <div className="companion-collectible-portrait">
        <img src={companionImage(companion.species)} alt={companionDisplayName(companion)} />
        <div className="companion-portrait-chips">
          <span className="companion-level-chip">Lv {progression.level}</span>
          <span className="companion-stage-chip">{companionStage(companion)}</span>
        </div>
      </div>
      <div className="companion-collectible-swatches" aria-label="Color regions 0 through 5">
        {swatches.map((swatch) => (
          <span
            key={swatch.id}
            className={`companion-swatch ${swatch.unused ? 'is-unused' : ''}`}
            style={{ background: swatch.hex }}
            title={swatch.tooltip}
            aria-label={swatch.tooltip}
            role="img"
          />
        ))}
      </div>
      {(!isExpanded || showcase) && <p className="companion-stat-glance">{glance}</p>}
      {isExpanded && !showcase && (
        <div className="companion-collectible-sheet">
          <div className="companion-collectible-pills">
            <span className="companion-stat-pill">{titleCase(companion.species)}</span>
            {companion.diet && <span className="companion-stat-pill">{titleCase(companion.diet)}</span>}
            <span className="companion-stat-pill">Imprint {progression.imprintPercent}%</span>
            <span className="companion-stat-pill">Maturity {progression.maturityPercent}%</span>
            <span className="companion-stat-pill">{gear || 'No gear'}</span>
          </div>
          <CompanionXpBar companion={companion} />
          <CompanionImprintMaturity companion={companion} />
          <CompanionAttributeSheet companion={companion} compact={compact} />
          {careSlot ? <div className="companion-collectible-care" onClick={stop}>{careSlot}</div> : null}
        </div>
      )}
      {!showcase && isExpanded && (
        <div className="companion-collectible-actions">
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              onSetActive?.(companion);
            }}
            disabled={!canField || active}
          >
            {active ? 'Active' : 'Set Active'}
          </button>
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              onCare?.(companion);
            }}
            disabled={careDisabled}
          >
            Care / Feed
          </button>
          {onTrain && (
            <button
              type="button"
              onClick={(event) => {
                stop(event);
                onTrain(companion);
              }}
            >
              Train
            </button>
          )}
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              onGear?.(companion);
            }}
          >
            Gear / Equip
          </button>
          <button
            type="button"
            onClick={(event) => {
              stop(event);
              inspect();
            }}
          >
            Inspect
          </button>
        </div>
      )}
    </article>
  );
}
