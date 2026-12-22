const CRAFT_MATERIALS = [
  { id: 'stone_chip', name: 'Stone Chip', icon: '🪨', note: 'Basic crafting base' },
  { id: 'copper_ore', name: 'Copper Ore', icon: '🟠', note: 'Raw metal stock' },
  { id: 'stonecrest_crystal', name: 'Stonecrest Crystal', icon: '🔷', note: 'Rare mineral' },
  { id: 'mycelial_geode', name: 'Mycelial Geode', icon: '💠', note: 'Epic fungal geode' },
];

const CRAFT_TIERS = [
  { tier: 'Stone', detail: 'Starter tools from Stone Chip' },
  { tier: 'Metal', detail: 'Copper Ore tools and fittings' },
  { tier: 'Tek', detail: 'Crystal and geode companion gear' },
];

function openWalletToConvert() {
  window.dispatchEvent(new CustomEvent('tektribe-open-wallet', { detail: { tab: 'currencies' } }));
}

export function ForgeView() {
  return (
    <div className="forge-view">
      <h1>Forge</h1>
      <p className="forge-phase">Phase 2 · Tool & Gear Crafting</p>
      <p className="forge-description">
        The Forge is the upcoming Tool & Gear Crafting station. Turn mined materials into Stone, then Metal, then Tek tools and companion gear.
      </p>

      <section className="forge-craft-card">
        <h2>Materials</h2>
        <ul className="forge-material-list">
          {CRAFT_MATERIALS.map((material) => (
            <li key={material.id}>
              <span className="forge-material-icon" aria-hidden="true">{material.icon}</span>
              <span>
                <strong>{material.name}</strong>
                <span className="forge-material-note">{material.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="forge-craft-card">
        <h2>Crafting path</h2>
        <ol className="forge-tier-list">
          {CRAFT_TIERS.map((entry) => (
            <li key={entry.tier}>
              <strong>{entry.tier}</strong>
              <span>{entry.detail}</span>
            </li>
          ))}
        </ol>
        <p className="forge-craft-soon">Tool and gear recipes arrive in Phase 2. Keep mining materials in the Pit.</p>
      </section>

      <section className="forge-wallet-cta">
        <p>Currency conversion now lives in your Wallet, under Currencies.</p>
        <button type="button" className="btn-primary" onClick={openWalletToConvert}>
          Open Wallet to Convert Currency
        </button>
      </section>
    </div>
  );
}
