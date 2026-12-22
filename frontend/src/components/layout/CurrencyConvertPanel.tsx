import { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useEconomyStore } from '../../stores/economyStore';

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

type QtyMode = 1 | 5 | 10 | 'custom' | 'max';

const CURRENCY_IMAGES: Record<string, string> = {
  dust: '/assets/Currency & Resource/ELE_Dust_20.png',
  shard: '/assets/Currency & Resource/ELE_Shard_20.png',
  cuboid: '/assets/Currency & Resource/ELE_Cuboid_20.png',
};

const CONVERT_GROUPS: { title: string; optionIds: string[] }[] = [
  { title: 'Dust ↔ Shard', optionIds: ['dust_to_shard', 'shard_to_dust'] },
  { title: 'Shard ↔ Cuboid', optionIds: ['shard_to_cuboid', 'cuboid_to_shard'] },
  { title: 'Cuboid → $ELE', optionIds: ['cuboid_to_ele'] },
];

const MAX_TIMES = 100;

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

function currencyLabel(currency: string): string {
  if (currency === 'ele') return '$ELE';
  if (currency === 'shard') return 'Shards';
  if (currency === 'cuboid') return 'Cuboids';
  return 'Dust';
}

interface CurrencyConvertPanelProps {
  onConverted?: () => void | Promise<void>;
}

export function CurrencyConvertPanel({ onConverted }: CurrencyConvertPanelProps) {
  const sessionToken = useAuthStore((s) => s.sessionToken);
  const dust = useEconomyStore((s) => s.dust);
  const shard = useEconomyStore((s) => s.shard);
  const cuboid = useEconomyStore((s) => s.cuboid);
  const ele = useEconomyStore((s) => s.ele);
  const setBalance = useEconomyStore((s) => s.setBalance);

  const [options, setOptions] = useState<ForgeOption[]>([]);
  const [selectedOption, setSelectedOption] = useState<string>('dust_to_shard');
  const [qtyMode, setQtyMode] = useState<QtyMode>(1);
  const [customTimes, setCustomTimes] = useState<number>(1);
  const [loading, setLoading] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState(false);

  const balances = useMemo(
    () => ({ dust, shard, cuboid, ele }),
    [dust, shard, cuboid, ele],
  );

  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}/api/forge/options`);
        if (!response.ok) {
          setOptionsError('Failed to load conversion options');
          return;
        }
        const data = await response.json();
        setOptions(Array.isArray(data) ? data : []);
        setOptionsError(null);
      } catch {
        setOptionsError('Failed to load conversion options');
      }
    };
    void fetchOptions();
  }, []);

  const selected = options.find((option) => option.id === selectedOption) ?? options[0];
  const inputBalance = selected
    ? balances[selected.input_currency as keyof typeof balances] ?? 0
    : 0;
  const maxTimes = selected
    ? Math.min(MAX_TIMES, Math.floor(inputBalance / selected.input_amount))
    : 0;

  const times = (() => {
    if (qtyMode === 'custom') return Math.max(1, Math.min(MAX_TIMES, customTimes || 1));
    if (qtyMode === 'max') return Math.max(1, maxTimes);
    return qtyMode;
  })();

  const requiredInput = selected ? selected.input_amount * times : 0;
  const canAfford = Boolean(selected) && inputBalance >= requiredInput && times >= 1;
  const convertDisabled = loading || !sessionToken || !selected || !canAfford;

  const handleConvert = async () => {
    if (!sessionToken) {
      setFeedback('Sign in to convert currency.');
      setFeedbackError(true);
      return;
    }
    if (!selected || convertDisabled) return;

    setLoading(true);
    setFeedback(null);
    setFeedbackError(false);

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/forge/refine`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          refinement_type: selected.id,
          times,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setFeedback(data.detail || 'Conversion failed');
        setFeedbackError(true);
        return;
      }

      const result = data as ForgeResult;
      if (result.new_balances) {
        setBalance({
          dust: result.new_balances.dust,
          shard: result.new_balances.shard,
          cuboid: result.new_balances.cuboid,
          ele: result.new_balances.ele,
        });
      }
      setFeedback(
        `Converted ${result.input_amount} ${currencyLabel(result.input_currency)} into ${result.output_amount} ${currencyLabel(result.output_currency)}.`,
      );
      setFeedbackError(false);
      await onConverted?.();
    } catch {
      setFeedback('Network error');
      setFeedbackError(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="wallet-convert" aria-labelledby="wallet-convert-title">
      <h3 id="wallet-convert-title" className="wallet-convert-title">Convert Currency</h3>
      <p className="wallet-convert-hint">
        Dust and Shards convert both ways, Shards and Cuboids convert both ways, and Cuboids refine into $ELE.
      </p>

      {!sessionToken && (
        <p className="wallet-convert-signin" role="status">
          Sign in to convert currency.
        </p>
      )}

      {optionsError && <div className="wallet-convert-feedback is-error">{optionsError}</div>}

      <div className="wallet-convert-groups">
        {CONVERT_GROUPS.map((group) => {
          const groupOptions = group.optionIds
            .map((id) => options.find((option) => option.id === id))
            .filter((option): option is ForgeOption => Boolean(option));
          if (groupOptions.length === 0) return null;
          return (
            <div key={group.title} className="wallet-convert-group">
              <h4 className="wallet-convert-group-title">{group.title}</h4>
              <div className={`wallet-convert-options ${groupOptions.length === 1 ? 'single' : ''}`}>
                {groupOptions.map((option) => {
                  const affordable = (balances[option.input_currency as keyof typeof balances] ?? 0)
                    >= option.input_amount;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      className={`wallet-convert-option ${selected?.id === option.id ? 'selected' : ''} ${affordable ? 'can-afford' : 'cannot-afford'}`}
                      onClick={() => {
                        setSelectedOption(option.id);
                        setFeedback(null);
                      }}
                    >
                      <div className="wallet-convert-option-header">
                        <CurrencyMark currency={option.input_currency} />
                        <span className="wallet-convert-arrow">{option.direction === 'down' ? '←' : '→'}</span>
                        <CurrencyMark currency={option.output_currency} />
                      </div>
                      <div className="wallet-convert-option-label">{option.label}</div>
                      <div className="wallet-convert-option-rate">
                        {option.input_amount} {option.input_currency} = {option.output_amount} {option.output_currency}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <div className="wallet-convert-panel">
          <div className="wallet-convert-qty" role="group" aria-label="Conversion quantity">
            {([1, 5, 10] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={`wallet-convert-qty-btn ${qtyMode === value ? 'selected' : ''}`}
                onClick={() => setQtyMode(value)}
              >
                ×{value}
              </button>
            ))}
            <button
              type="button"
              className={`wallet-convert-qty-btn ${qtyMode === 'custom' ? 'selected' : ''}`}
              onClick={() => setQtyMode('custom')}
            >
              Custom
            </button>
            <button
              type="button"
              className={`wallet-convert-qty-btn ${qtyMode === 'max' ? 'selected' : ''}`}
              onClick={() => setQtyMode('max')}
              disabled={maxTimes < 1}
            >
              Max
            </button>
          </div>

          {qtyMode === 'custom' && (
            <label className="wallet-convert-custom">
              Times
              <input
                type="number"
                min={1}
                max={MAX_TIMES}
                value={customTimes}
                onChange={(event) => {
                  const next = parseInt(event.target.value, 10);
                  setCustomTimes(Number.isFinite(next) ? Math.max(1, Math.min(MAX_TIMES, next)) : 1);
                }}
              />
            </label>
          )}

          <div className="wallet-convert-calc">
            <div className="wallet-convert-calc-row">
              <span>Spend</span>
              <span>{requiredInput.toLocaleString()} {currencyLabel(selected.input_currency)}</span>
            </div>
            <div className="wallet-convert-calc-row">
              <span>Receive</span>
              <span>{(selected.output_amount * times).toLocaleString()} {currencyLabel(selected.output_currency)}</span>
            </div>
          </div>

          {!sessionToken ? (
            <p className="wallet-convert-status">Sign in to convert currency.</p>
          ) : !canAfford ? (
            <p className="wallet-convert-status">
              Need {requiredInput.toLocaleString()} {currencyLabel(selected.input_currency)} (have {inputBalance.toLocaleString()}).
            </p>
          ) : null}

          <button
            type="button"
            className="btn-primary wallet-convert-btn"
            onClick={handleConvert}
            disabled={convertDisabled}
          >
            {loading ? 'Converting...' : 'Convert'}
          </button>
        </div>
      )}

      {feedback && (
        <div className={`wallet-convert-feedback ${feedbackError ? 'is-error' : 'is-success'}`} role="status">
          {feedback}
        </div>
      )}
    </section>
  );
}
