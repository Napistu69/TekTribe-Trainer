import { useEffect, useState, type CSSProperties } from 'react';
import { CompanionCollectibleCard } from './CompanionCollectibleCard';
import {
  CompanionAttributeSheet,
  CompanionImprintMaturity,
  CompanionXpBar,
} from './CompanionAttributeSheet';
import {
  PROVENANCE_LABEL,
  colorRegionSwatches,
  companionDisplayName,
  formatEditionSerial,
  isFieldCompanionSpecies,
  lineageLabel,
  resolveCollectibleRarity,
  titleCase,
  type CollectibleCompanion,
} from './companionCollectible';
import { buildCompanionNftMetadata, resolveCompanionSex } from '../../lib/companionAttributes';
import { CompanionSexBadge } from './CompanionSexBadge';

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
  const [metaOpen, setMetaOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setMetaOpen(false);
      setCopied(false);
    }
  }, [open]);

  if (!open || !companion) return null;

  const rarity = resolveCollectibleRarity(companion.rarity, companion.life_stage);
  const serial = formatEditionSerial(companion.uuid, rosterIndex);
  const swatches = colorRegionSwatches(companion);
  const canField = isFieldCompanionSpecies(companion.species);
  const metadata = buildCompanionNftMetadata(companion, rosterIndex);
  const metadataJson = JSON.stringify(metadata, null, 2);
  const rarityStyle = {
    '--card-rarity': rarity.frame,
    '--card-glow': rarity.glow,
    '--card-ink': rarity.ink,
    '--card-metal': rarity.metal,
  } as CSSProperties;

  const copyMetadata = async () => {
    try {
      await navigator.clipboard.writeText(metadataJson);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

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
          <h2 id="companion-inspect-title">
            {companionDisplayName(companion)}
            <CompanionSexBadge companion={companion} />
          </h2>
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
              <div className="companion-inspect-stat"><span>Sex</span><strong>{resolveCompanionSex(companion)}</strong></div>
              <div className="companion-inspect-stat"><span>Stage</span><strong>{titleCase(companion.display_life_stage || companion.life_stage)}</strong></div>
              <div className="companion-inspect-stat"><span>Diet</span><strong>{companion.diet ? titleCase(companion.diet) : 'Unknown'}</strong></div>
              {companion.personality_type && (
                <div className="companion-inspect-stat"><span>Trait</span><strong>{titleCase(companion.personality_type)}</strong></div>
              )}
            </div>
            <CompanionXpBar companion={companion} />
            <CompanionImprintMaturity companion={companion} />
            <CompanionAttributeSheet companion={companion} />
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
            <div className="companion-nft-metadata">
              <button
                type="button"
                className="companion-nft-toggle"
                aria-expanded={metaOpen}
                onClick={() => setMetaOpen((value) => !value)}
              >
                NFT Metadata
              </button>
              {metaOpen && (
                <div className="companion-nft-preview">
                  <div className="companion-nft-preview-top">
                    <span>Canonical ERC-721 / Metaplex JSON · Off-Chain (Chain-Ready)</span>
                    <button type="button" className="btn-secondary" onClick={() => { void copyMetadata(); }}>
                      {copied ? 'Copied' : 'Copy JSON'}
                    </button>
                  </div>
                  <pre className="companion-nft-json">{metadataJson}</pre>
                </div>
              )}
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
