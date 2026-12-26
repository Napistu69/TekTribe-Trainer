import { type CollectibleCompanion } from './companionCollectible';
import {
  resolveCompanionAttributes,
  type ResolvedCompanionAttribute,
} from '../../lib/companionAttributes';

export function CompanionXpBar({ companion }: { companion: CollectibleCompanion }) {
  const { progression } = resolveCompanionAttributes(companion);
  const nextLabel = progression.xpForNextLevel > 0
    ? `${progression.xpIntoLevel} / ${progression.xpForNextLevel} XP`
    : 'Max Level';
  return (
    <div className="companion-xp-block" aria-label={`Level ${progression.level} experience`}>
      <div className="companion-progress-label">
        <span>Level {progression.level}</span>
        <span>{progression.experience} XP · {nextLabel}</span>
      </div>
      <div className="companion-progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progression.xpProgress * 100)}>
        <div className="companion-progress-fill is-xp" style={{ width: `${progression.xpProgress * 100}%` }} />
      </div>
    </div>
  );
}

export function CompanionImprintMaturity({ companion }: { companion: CollectibleCompanion }) {
  const { progression } = resolveCompanionAttributes(companion);
  return (
    <div className="companion-imprint-maturity">
      <div className="companion-progress-meter">
        <div className="companion-progress-label">
          <span>Imprint</span>
          <span>{progression.imprintPercent}%</span>
        </div>
        <div className="companion-progress-track">
          <div className="companion-progress-fill is-imprint" style={{ width: `${progression.imprintPercent}%` }} />
        </div>
      </div>
      <div className="companion-progress-meter">
        <div className="companion-progress-label">
          <span>Maturity</span>
          <span>{progression.maturityPercent}%</span>
        </div>
        <div className="companion-progress-track">
          <div className="companion-progress-fill is-maturity" style={{ width: `${progression.maturityPercent}%` }} />
        </div>
      </div>
    </div>
  );
}

function AttributeCell({ attr }: { attr: ResolvedCompanionAttribute }) {
  return (
    <div className="companion-attr-cell" data-attr={attr.key}>
      <span>{attr.traitType}</span>
      <strong>{attr.formatted}</strong>
    </div>
  );
}

export function CompanionAttributeSheet({
  companion,
  compact = false,
}: {
  companion: CollectibleCompanion;
  compact?: boolean;
}) {
  const sheet = resolveCompanionAttributes(companion);
  return (
    <div
      className={`companion-attr-grid ${compact ? 'is-compact' : ''}`}
      aria-label="ARK companion attributes"
    >
      {sheet.attributes.map((attr) => (
        <AttributeCell key={attr.key} attr={attr} />
      ))}
    </div>
  );
}
