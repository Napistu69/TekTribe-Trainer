import { useEffect, useState } from 'react';
import { useAuthStore } from '../stores/authStore';
import { useEconomyStore } from '../stores/economyStore';

interface ForgeOption {
  id: string;
  direction: 'up' | 'down' | string;
  label: string;
  input_currency: string;
  input_amount: number;
  output_currency: string;
  output_amount: number;
}

interface ForgeResult {
  success: boolean;
  refinement_type: string;
  input_currency: string;
  input_amount: number;
  output_currency: string;
  output_amount: number;
  times: number;
  new_balances: {
    dust: number;
    shard: number;
    cuboid: number;
    ele: number;
  };
}

const CURRENCY_IMAGES: Record<string, string> = {
  dust: '/assets/Currency & Resource/ELE_Dust_20.png',
  shard: '/assets/Currency & Resource/ELE_Shard_20.png',
  cuboid: '/assets/Currency & Resource/ELE_Cuboid_20.png',
};

const FORGE_GROUPS: { title: string; optionIds: string[] }[] = [
  { title: 'Dust ↔ Shard', optionIds: ['dust_to_shard', 'shard_to_dust'] },
  { title: 'Shard ↔ Cuboid', optionIds: ['shard_to_cuboid', 'cuboid_to_shard'] },
  { title: 'Cuboid → $ELE', optionIds: ['cuboid_to_ele'] },
];

function CurrencyMark({ currency }: { currency: string }) {
  if (currency === 'ele') {
    return (
      <span className="ele-badge" aria-label="$ELE">
        $ELE
      </span>
    );
  }
  return (
    <img
      src={CURRENCY_IMAGES[currency]}
      alt={currency}
      className="currency-icon"
    />
  );
}

export function ForgeView() {
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const setBalance = useEconomyStore((s) => s.setBalance);
  const [options, setOptions] = useState<ForgeOption[]>([]);
  const [selectedOption, setSelectedOption] = useState<string>('dust_to_shard');
  const [times, setTimes] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ForgeResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/forge/options`);
        const data = await response.json();
        setOptions(data);
      } catch {
        setError('Failed to load refinement options');
      }
    };
    void fetchOptions();
  }, []);

  const handleRefine = async () => {
    if (!sessionToken) {
      setError('Sign in to refine currency.');
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/forge/refine`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          refinement_type: selectedOption,
          times,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.detail || 'Refinement failed');
      } else {
        setResult(data);
        if (data.new_balances) {
          setBalance({
            dust: data.new_balances.dust,
            shard: data.new_balances.shard,
            cuboid: data.new_balances.cuboid,
            ele: data.new_balances.ele,
          });
        }
      }
    } catch {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  };

  const selected = options.find((option) => option.id === selectedOption);
  const actionLabel = selected?.direction === 'down' ? 'Unrefine' : 'Refine';

  return (
    <div className="forge-view">
      <h1>Forge</h1>
      <p className="forge-description">
        Move currency up or down the forge. Dust and Shards convert both ways, Shards and Cuboids convert both ways, and Cuboids refine into $ELE.
      </p>

      {!sessionToken && (
        <p className="forge-signin" role="status">
          Sign in to refine currency.
        </p>
      )}

      <div className="forge-groups">
        {FORGE_GROUPS.map((group) => {
          const groupOptions = group.optionIds
            .map((id) => options.find((option) => option.id === id))
            .filter((option): option is ForgeOption => Boolean(option));
          if (groupOptions.length === 0) return null;
          return (
            <section key={group.title} className="forge-group">
              <h2 className="forge-group-title">{group.title}</h2>
              <div className={`forge-group-options ${groupOptions.length === 1 ? 'single' : ''}`}>
                {groupOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    className={`forge-option ${selectedOption === option.id ? 'selected' : ''}`}
                    onClick={() => setSelectedOption(option.id)}
                  >
                    <div className="forge-option-header">
                      <CurrencyMark currency={option.input_currency} />
                      <span className="forge-arrow">{option.direction === 'down' ? '←' : '→'}</span>
                      <CurrencyMark currency={option.output_currency} />
                    </div>
                    <div className="forge-option-label">{option.label}</div>
                    <div className="forge-option-rate">
                      {option.input_amount} {option.input_currency} = {option.output_amount} {option.output_currency}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      {selected && (
        <div className="forge-refine-panel">
          <h3>{actionLabel} {selected.label}</h3>
          <div className="forge-calc">
            <div className="forge-calc-row">
              <span>Input:</span>
              <span>{selected.input_amount * times} {selected.input_currency}</span>
            </div>
            <div className="forge-calc-row">
              <span>Output:</span>
              <span>{selected.output_amount * times} {selected.output_currency}</span>
            </div>
          </div>

          <div className="forge-times">
            <label htmlFor="forge-times">Times:</label>
            <input
              id="forge-times"
              type="number"
              min={1}
              max={100}
              value={times}
              onChange={(event) => setTimes(Math.max(1, Math.min(100, parseInt(event.target.value, 10) || 1)))}
            />
          </div>

          <button
            type="button"
            className="btn-primary forge-refine-btn"
            onClick={handleRefine}
            disabled={loading || !sessionToken}
          >
            {loading ? 'Refining...' : actionLabel}
          </button>
        </div>
      )}

      {result && (
        <div className="forge-result">
          <h4>Refinement Complete!</h4>
          <p>
            Converted {result.input_amount} {result.input_currency} into {result.output_amount} {result.output_currency}
          </p>
        </div>
      )}

      {error && <div className="forge-error">{error}</div>}
    </div>
  );
}
