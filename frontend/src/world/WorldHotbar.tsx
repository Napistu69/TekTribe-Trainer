import { AssetIcon } from '../components/shared/AssetIcon';
import type { FieldCompanion, ToolTier, WorldTool } from './types';
import { worldCompanionLook } from './worldCompanionCatalog';

const TOOL_SLOTS: Array<{ slot: number; tier: ToolTier; label: string }> = [
  { slot: 1, tier: 'stone', label: 'Stone' },
  { slot: 2, tier: 'metal', label: 'Metal' },
  { slot: 3, tier: 'tek', label: 'Tek' },
];

const COMPANION_SLOTS: Array<{ slot: number; companion: FieldCompanion; label: string }> = [
  { slot: 4, companion: 'dodo', label: 'Dodo' },
  { slot: 5, companion: 'parasaur', label: 'Parasaur' },
  { slot: 6, companion: 'ankylo', label: 'Ankylo' },
];

const GEAR_FOR: Partial<Record<FieldCompanion, { id: string; short: string }>> = {
  dodo: { id: 'gear_dodo_satchel', short: 'Satchel' },
  parasaur: { id: 'gear_parasaur_collar', short: 'Collar' },
  ankylo: { id: 'gear_ankylo_harness', short: 'Harness' },
};

export interface WorldHotbarProps {
  tools: WorldTool[];
  toolTier: ToolTier;
  fieldCompanion: FieldCompanion;
  ownedCompanions: Record<FieldCompanion, boolean>;
  equippedGear: string[];
  onEquip: (tier: ToolTier) => void;
  onSwitch: (companion: FieldCompanion) => void;
  onOpenRoster: () => void;
}

export function WorldHotbar({
  tools,
  toolTier,
  fieldCompanion,
  ownedCompanions,
  equippedGear,
  onEquip,
  onSwitch,
  onOpenRoster,
}: WorldHotbarProps) {
  const unlocked = new Set(tools.filter((tool) => tool.unlocked).map((tool) => tool.tier));

  return (
    <div className="world-hotbar-dock">
      <p className="world-hotbar-hints" aria-hidden>
        LMB/F Swing · RMB/R Send · E Scan · Q Sonar · 1–7 Hotbar · Tab Companion · C Radial
      </p>
      <div className="world-hotbar" role="toolbar" aria-label="World hotbar">
        {TOOL_SLOTS.map((item) => {
          const locked = !unlocked.has(item.tier);
          const active = toolTier === item.tier;
          return (
            <button
              key={item.slot}
              type="button"
              className={`world-hotbar-slot slot-${item.slot}${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
              aria-label={`${item.slot} ${item.label}${locked ? ' locked' : ''}`}
              aria-pressed={active}
              onClick={() => onEquip(item.tier)}
            >
              <span className="world-hotbar-num">{item.slot}</span>
              <AssetIcon id={item.tier} alt="" size="compact" className="world-hotbar-icon" />
              <span className="world-hotbar-label">{item.label}</span>
              {locked && <span className="world-hotbar-lock" aria-hidden>Lock</span>}
            </button>
          );
        })}
        {COMPANION_SLOTS.map((item) => {
          const owned = ownedCompanions[item.companion];
          const active = fieldCompanion === item.companion;
          const gear = GEAR_FOR[item.companion];
          const geared = Boolean(gear && equippedGear.includes(gear.id));
          return (
            <button
              key={item.slot}
              type="button"
              className={`world-hotbar-slot slot-${item.slot}${active ? ' is-active' : ''}${owned ? '' : ' is-locked'}${geared ? ' has-gear' : ''}`}
              aria-label={`${item.slot} ${item.label}${owned ? '' : ' locked'}`}
              aria-pressed={active}
              onClick={() => onSwitch(item.companion)}
            >
              <span className="world-hotbar-num">{item.slot}</span>
              <span className="world-hotbar-label">{item.label}</span>
              {geared && gear && (
                <span className="world-hotbar-gear">
                  <AssetIcon id={gear.id} alt="" size="compact" className="world-hotbar-icon" />
                  {gear.short}
                </span>
              )}
              {!owned && <span className="world-hotbar-lock" aria-hidden>Lock</span>}
            </button>
          );
        })}
        <button
          type="button"
          className={`world-hotbar-slot slot-7${['dodo', 'parasaur', 'ankylo'].includes(fieldCompanion) ? '' : ' is-active'}`}
          aria-label={`7 Roster ${worldCompanionLook(fieldCompanion).label}`}
          onClick={onOpenRoster}
        >
          <span className="world-hotbar-num">7</span>
          <span className="world-hotbar-label">Roster</span>
        </button>
        {[8, 9].map((slot) => (
          <button
            key={slot}
            type="button"
            className="world-hotbar-slot is-empty"
            aria-label={`${slot} empty`}
            disabled
          >
            <span className="world-hotbar-num">{slot}</span>
            <span className="world-hotbar-label">Open</span>
          </button>
        ))}
      </div>
    </div>
  );
}
