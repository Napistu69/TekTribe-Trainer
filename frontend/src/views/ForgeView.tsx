import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';
import { worldAudio } from '../world/worldAudio';

interface Ingredient {
  type: 'material' | 'currency' | 'item';
  id: string;
  name: string;
  required: number;
  owned: number;
}

interface Blueprint {
  id: string;
  name: string;
  category: 'pickaxe' | 'companion_gear' | string;
  description: string;
  effect_summary: string;
  ingredients: Ingredient[];
  owned: boolean;
  can_craft: boolean;
  tier?: string;
  species?: string;
}

interface BlueprintResponse {
  blueprints: Blueprint[];
  balances: { dust: number; shard: number; cuboid: number; ele: number };
  equipped_tool_tier: string;
}

function apiUrl(path: string): string {
  return `${import.meta.env.VITE_API_URL}${path}`;
}

function openWalletToConvert() {
  window.dispatchEvent(new CustomEvent('tektribe-open-wallet', { detail: { tab: 'currencies' } }));
}

function BlueprintCard({
  blueprint,
  equippedTier,
  busy,
  onCraft,
}: {
  blueprint: Blueprint;
  equippedTier: string;
  busy: boolean;
  onCraft: (id: string) => void;
}) {
  const equipped = blueprint.category === 'pickaxe' && blueprint.tier === equippedTier && blueprint.owned;
  return (
    <article className={`forge-blueprint-card ${blueprint.owned ? 'is-owned' : ''}`}>
      <header>
        <h3>{blueprint.name}</h3>
        {blueprint.owned && (
          <span className="forge-owned-badge">{equipped ? 'Equipped' : 'Owned'}</span>
        )}
      </header>
      <p className="forge-effect">{blueprint.effect_summary}</p>
      <ul className="forge-ingredient-pills">
        {blueprint.ingredients.map((ingredient) => {
          const ready = ingredient.owned >= ingredient.required;
          return (
            <li key={`${blueprint.id}-${ingredient.id}`} className={ready ? 'is-ready' : 'is-short'}>
              {ingredient.name} {ingredient.owned}/{ingredient.required}
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        className="btn-primary forge-craft-btn"
        disabled={blueprint.owned || !blueprint.can_craft || busy}
        onClick={() => onCraft(blueprint.id)}
      >
        {blueprint.owned ? (equipped ? 'Equipped' : 'Owned') : 'Craft'}
      </button>
    </article>
  );
}

export function ForgeView() {
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const [data, setData] = useState<BlueprintResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!sessionToken) return;
    try {
      const response = await fetch(apiUrl('/api/forge/blueprints'), {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!response.ok) {
        setError('Could not load Forge blueprints.');
        return;
      }
      const body = (await response.json()) as BlueprintResponse;
      setData(body);
      setError(null);
      setBalance(body.balances);
    } catch {
      setError('Could not load Forge blueprints.');
    }
  }, [sessionToken, setBalance]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const craft = async (blueprintId: string) => {
    if (!sessionToken) return;
    worldAudio.unlock();
    setBusyId(blueprintId);
    setBanner(null);
    try {
      const response = await fetch(apiUrl('/api/forge/craft'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ blueprint_id: blueprintId }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const detail = typeof body.detail === 'string' ? body.detail : 'Craft failed';
        setBanner(detail);
        return;
      }
      const crafted = data?.blueprints.find((item) => item.id === blueprintId);
      const name = crafted?.name ?? 'Item';
      setBanner(`Crafted ${name}`);
      if (crafted?.category === 'pickaxe') {
        worldAudio.play('forge_craft_pickaxe');
        worldAudio.play('tool_equip');
      } else {
        worldAudio.play('forge_craft_gear');
      }
      if (body.balances) setBalance(body.balances);
      await refresh();
    } catch {
      setBanner('Craft failed');
    } finally {
      setBusyId(null);
    }
  };

  const pickaxes = useMemo(
    () => data?.blueprints.filter((item) => item.category === 'pickaxe') ?? [],
    [data],
  );
  const gear = useMemo(
    () => data?.blueprints.filter((item) => item.category === 'companion_gear') ?? [],
    [data],
  );

  return (
    <div className="forge-view forge-phase2">
      <h1>Tool & Gear Forge</h1>
      <p className="forge-phase">Phase 2 · Stone → Metal → Tek</p>

      <section className="forge-wallet-cta">
        <p>Currency conversion lives in your Wallet, under Currencies.</p>
        <button type="button" className="btn-primary" onClick={openWalletToConvert}>
          Open Wallet to Convert Currency
        </button>
      </section>

      {banner && <p className="forge-banner" role="status">{banner}</p>}
      {error && <p className="forge-error">{error}</p>}
      {!data && !error && <p className="forge-description">Heating the forge…</p>}

      {data && (
        <>
          <section className="forge-section">
            <h2>Pickaxes</h2>
            <div className="forge-blueprint-grid">
              {pickaxes.map((blueprint) => (
                <BlueprintCard
                  key={blueprint.id}
                  blueprint={blueprint}
                  equippedTier={data.equipped_tool_tier}
                  busy={busyId !== null}
                  onCraft={(id) => void craft(id)}
                />
              ))}
            </div>
          </section>

          <section className="forge-section">
            <h2>Companion Gear</h2>
            <div className="forge-blueprint-grid">
              {gear.map((blueprint) => (
                <BlueprintCard
                  key={blueprint.id}
                  blueprint={blueprint}
                  equippedTier={data.equipped_tool_tier}
                  busy={busyId !== null}
                  onCraft={(id) => void craft(id)}
                />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
