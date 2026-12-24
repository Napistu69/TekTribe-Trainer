import { useEffect, type CSSProperties } from 'react';
import { CompanionCollectibleCard } from './CompanionCollectibleCard';
import {
  PROVENANCE_LABEL,
  carePercent,
  colorRegionSwatches,
  companionDisplayName,
  companionStatEntries,
  formatEditionSerial,
  isFieldCompanionSpecies,
  lineageLabel,
  resolveCollectibleRarity,
  titleCase,
  type CollectibleCompanion,
} from './companionCollectible';

export interface CompanionInspectModalProps {
  companion: CollectibleCompanion | null;
  open: boolean;
  rosterIndex?: number;
  active?: boolean;
  equippedGear?: string[];
  onClose: () => void;
  onSetActive?: (companion: CollectibleCompanion) => void;
  onCare?: (companion: CollectibleCompanion) => void;
  onGear?: (companion: CollectibleCompanion) => void;
}

export function CompanionInspectModal({
  companion,
  open,
  rosterIndex = 0,
  active = false,
  equippedGear,
  onClose,
  onSetActive,
  onCare,
  onGear,
}: CompanionInspectModalProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !companion) return null;

  const rarity = resolveCollectibleRarity(companion.rarity, companion.life_stage);
  const serial = formatEditionSerial(companion.uuid, rosterIndex);
  const stats = companionStatEntries(companion);
  const swatches = colorRegionSwatches(companion);
  const canField = isFieldCompanionSpecies(companion.species);
  const rarityStyle = {
    '--card-rarity': rarity.frame,
    '--card-glow': rarity.glow,
    '--card-ink': rarity.ink,
    '--card-metal': rarity.metal,
  } as CSSProperties;

  return (
    <div
      className="companion-inspect-overlay"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="companion-inspect-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="companion-inspect-title"
        data-rarity={rarity.key}
        style={rarityStyle}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="companion-inspect-top">
          <h2 id="companion-inspect-title">{companionDisplayName(companion)}</h2>
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="companion-inspect-layout">
          <CompanionCollectibleCard
            companion={companion}
            rosterIndex={rosterIndex}
            selected
            active={active}
            equippedGear={equippedGear}
            showcase
          />
          <div>
            <div className="companion-inspect-grid">
              <div className="companion-inspect-stat"><span>Rarity</span><strong>{rarity.label}</strong></div>
              <div className="companion-inspect-stat"><span>Stage</span><strong>{titleCase(companion.display_life_stage || companion.life_stage)}</strong></div>
              <div className="companion-inspect-stat"><span>Bond</span><strong>{companion.imprint_level}</strong></div>
              <div className="companion-inspect-stat"><span>Diet</span><strong>{companion.diet ? titleCase(companion.diet) : 'Unknown'}</strong></div>
              <div className="companion-inspect-stat"><span>Hunger</span><strong>{carePercent(companion.care_state?.hunger)}%</strong></div>
              <div className="companion-inspect-stat"><span>Energy</span><strong>{carePercent(companion.care_state?.energy)}%</strong></div>
              <div className="companion-inspect-stat"><span>Happiness</span><strong>{carePercent(companion.care_state?.morale)}%</strong></div>
              <div className="companion-inspect-stat"><span>Cleanliness</span><strong>{carePercent(companion.care_state?.cleanliness)}%</strong></div>
              {companion.personality_type && (
                <div className="companion-inspect-stat"><span>Trait</span><strong>{titleCase(companion.personality_type)}</strong></div>
              )}
              {stats.map(([stat, value]) => (
                <div key={stat} className="companion-inspect-stat">
                  <span>{titleCase(stat)}</span>
                  <strong>{value.toFixed(1)}</strong>
                </div>
              ))}
            </div>
            <div className="companion-inspect-regions">
              {swatches.map((swatch) => (
                <div key={swatch.id} className="companion-inspect-region">
                  <span
                    className={`companion-swatch ${swatch.unused ? 'is-unused' : ''}`}
                    style={{ background: swatch.hex }}
                    title={swatch.tooltip}
                    aria-label={swatch.tooltip}
                    role="img"
                  />
                  <span>{swatch.tooltip}</span>
                </div>
              ))}
            </div>
            <div className="companion-provenance">
              <strong>{PROVENANCE_LABEL}</strong>
              <p>Serial {serial}</p>
              <p>{titleCase(companion.species)} · {lineageLabel(companion)}</p>
              {companion.creation_timestamp && <p>Recorded {companion.creation_timestamp}</p>}
            </div>
            <div className="companion-inspect-actions">
              <button
                type="button"
                className="btn-primary"
                disabled={!canField || active}
                onClick={() => onSetActive?.(companion)}
              >
                {active ? 'Active' : 'Set Active'}
              </button>
              <button type="button" className="btn-secondary" onClick={() => onCare?.(companion)}>
                Care / Feed
              </button>
              <button type="button" className="btn-secondary" onClick={() => onGear?.(companion)}>
                Gear / Equip
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
