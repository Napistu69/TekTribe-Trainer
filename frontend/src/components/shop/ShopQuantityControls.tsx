import { useEffect, useState } from 'react';
import {
  SHOP_MAX_QUANTITY,
  SHOP_QTY_PRESETS,
  type ShopQtyMode,
} from '../../lib/shopQuantity';

interface ShopQuantityControlsProps {
  itemKey: string;
  qtyMode: ShopQtyMode;
  customQty: number;
  resolvedQty: number;
  maxDisabled: boolean;
  onMode: (mode: ShopQtyMode) => void;
  onCustom: (value: number) => void;
}

export function ShopQuantityControls({
  itemKey,
  qtyMode,
  customQty,
  resolvedQty,
  maxDisabled,
  onMode,
  onCustom,
}: ShopQuantityControlsProps) {
  const displayed = qtyMode === 'custom' ? customQty : resolvedQty;
  const [draft, setDraft] = useState(String(displayed));

  useEffect(() => {
    setDraft(String(displayed));
  }, [displayed]);

  const commitDraft = (raw: string) => {
    const next = parseInt(raw, 10);
    const clamped = Number.isFinite(next) ? Math.max(1, Math.min(SHOP_MAX_QUANTITY, next)) : 1;
    setDraft(String(clamped));
    onCustom(clamped);
  };

  return (
    <div className="shop-qty" data-shop-qty={itemKey}>
      <label className="shop-qty-custom">
        Qty
        <input
          type="number"
          min={1}
          max={SHOP_MAX_QUANTITY}
          inputMode="numeric"
          value={draft}
          aria-label={`Quantity for ${itemKey}`}
          onChange={(event) => {
            const raw = event.target.value;
            setDraft(raw);
            if (raw === '') return;
            const next = parseInt(raw, 10);
            if (Number.isFinite(next)) {
              onCustom(Math.max(1, Math.min(SHOP_MAX_QUANTITY, next)));
            }
          }}
          onBlur={() => commitDraft(draft)}
        />
      </label>
      <div className="shop-qty-picks" role="group" aria-label={`Quantity presets for ${itemKey}`}>
        {SHOP_QTY_PRESETS.map((value) => (
          <button
            key={value}
            type="button"
            className={`shop-qty-btn ${qtyMode === value ? 'selected' : ''}`}
            onClick={() => onMode(value)}
          >
            ×{value}
          </button>
        ))}
        <button
          type="button"
          className={`shop-qty-btn ${qtyMode === 'max' ? 'selected' : ''}`}
          onClick={() => onMode('max')}
          disabled={maxDisabled}
        >
          Max
        </button>
      </div>
    </div>
  );
}
