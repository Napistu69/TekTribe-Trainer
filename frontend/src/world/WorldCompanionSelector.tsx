import { COMPANION_IMAGES } from '../components/companions/companionCollectible';
import {
  WORLD_FIELD_SPECIES,
  worldCompanionLook,
  type WorldFieldSpecies,
} from './worldCompanionCatalog';

export interface WorldCompanionSelectorProps {
  open: boolean;
  active: WorldFieldSpecies;
  owned: Record<WorldFieldSpecies, boolean>;
  onChoose: (species: WorldFieldSpecies) => void;
  onClose: () => void;
}

export function WorldCompanionSelector({
  open,
  active,
  owned,
  onChoose,
  onClose,
}: WorldCompanionSelectorProps) {
  if (!open) return null;

  return (
    <div className="world-companion-selector" role="dialog" aria-label="Companion selector">
      <div className="world-companion-selector-panel">
        <header>
          <p className="world-companion-selector-kicker">Field roster</p>
          <h2>Choose a companion</h2>
          <button type="button" className="world-companion-selector-close" onClick={onClose}>
            Close
          </button>
        </header>
        <div className="world-companion-selector-grid">
          {WORLD_FIELD_SPECIES.map((species) => {
            const look = worldCompanionLook(species);
            const isOwned = owned[species];
            const isActive = active === species;
            return (
              <button
                key={species}
                type="button"
                className={`world-companion-selector-card${isActive ? ' is-active' : ''}${isOwned ? '' : ' is-locked'}`}
                disabled={!isOwned}
                aria-pressed={isActive}
                onClick={() => onChoose(species)}
              >
                <img src={COMPANION_IMAGES[species]} alt="" />
                <span>{look.label}</span>
                <small>{isOwned ? (look.flying ? 'Flyer' : 'Field') : 'Locked'}</small>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
