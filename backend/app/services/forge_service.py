"""Forge service — two-way currency refinement (Dust <> Shards <> Cuboids > $ELE)."""
from datetime import datetime, timezone

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.models import CurrencyLedger
from app.services.currency_service import _append_transaction, _new_ledger

# One source of truth for GET /forge/options and POST /forge/refine.
# Upward and downward rates are symmetrical except Cuboid → $ELE, which is one-way.
CONVERSIONS: list[dict] = [
    {
        "id": "dust_to_shard",
        "direction": "up",
        "label": "Dust → Shard",
        "input_currency": "dust",
        "input_amount": 100,
        "output_currency": "shard",
        "output_amount": 10,
    },
    {
        "id": "shard_to_dust",
        "direction": "down",
        "label": "Shard → Dust",
        "input_currency": "shard",
        "input_amount": 10,
        "output_currency": "dust",
        "output_amount": 100,
    },
    {
        "id": "shard_to_cuboid",
        "direction": "up",
        "label": "Shard → Cuboid",
        "input_currency": "shard",
        "input_amount": 100,
        "output_currency": "cuboid",
        "output_amount": 10,
    },
    {
        "id": "cuboid_to_shard",
        "direction": "down",
        "label": "Cuboid → Shard",
        "input_currency": "cuboid",
        "input_amount": 10,
        "output_currency": "shard",
        "output_amount": 100,
    },
    {
        "id": "cuboid_to_ele",
        "direction": "up",
        "label": "Cuboid → $ELE",
        "input_currency": "cuboid",
        "input_amount": 10,
        "output_currency": "ele",
        "output_amount": 1,
    },
]

_CONVERSIONS_BY_ID = {item["id"]: item for item in CONVERSIONS}


def _balance(ledger: CurrencyLedger, currency: str) -> int:
    return getattr(ledger, f"{currency}_balance") or 0


def _set_balance(ledger: CurrencyLedger, currency: str, amount: int) -> None:
    setattr(ledger, f"{currency}_balance", amount)


async def get_refinement_options() -> list[dict]:
    """Return every forge conversion with direction, label, and exact amounts."""
    return [dict(item) for item in CONVERSIONS]


async def refine_currency(
    user_id: str,
    refinement_type: str,
    times: int = 1,
) -> dict:
    """Convert currency up or down the forge in one locked ledger transaction.

    A missing ledger is created at zero inside the transaction, matching
    currency_service helpers. The row is locked with SELECT … FOR UPDATE.
    The transaction log is replaced (not mutated in place) and flagged so the
    JSONB write persists. Insufficient funds roll back with no balance change.
    """
    conversion = _CONVERSIONS_BY_ID.get(refinement_type)
    if conversion is None:
        return {"success": False, "error": "Invalid refinement type"}

    if times < 1 or times > 100:
        return {"success": False, "error": "Times must be between 1 and 100"}

    input_currency = conversion["input_currency"]
    output_currency = conversion["output_currency"]
    total_input = conversion["input_amount"] * times
    total_output = conversion["output_amount"] * times
    entry_type = "unrefine" if conversion["direction"] == "down" else "refine"

    async with AsyncSessionLocal() as session:
        result = await session.execute(
            select(CurrencyLedger)
            .where(CurrencyLedger.user_id == user_id)
            .with_for_update()
        )
        ledger = result.scalar_one_or_none()
        if ledger is None:
            ledger = _new_ledger(user_id)
            session.add(ledger)
            await session.flush()

        current_balance = _balance(ledger, input_currency)
        if current_balance < total_input:
            await session.rollback()
            return {
                "success": False,
                "error": (
                    f"Insufficient {input_currency}. "
                    f"Need {total_input}, have {current_balance}"
                ),
                "current_balance": current_balance,
                "required": total_input,
            }

        _set_balance(ledger, input_currency, current_balance - total_input)
        _set_balance(
            ledger,
            output_currency,
            _balance(ledger, output_currency) + total_output,
        )
        ledger.updated_at = datetime.now(timezone.utc)
        _append_transaction(ledger, {
            "type": entry_type,
            "refinement_type": refinement_type,
            "direction": conversion["direction"],
            "input_currency": input_currency,
            "input_amount": total_input,
            "output_currency": output_currency,
            "output_amount": total_output,
            "times": times,
            "timestamp": str(datetime.now(timezone.utc)),
        })
        await session.commit()

        return {
            "success": True,
            "refinement_type": refinement_type,
            "input_currency": input_currency,
            "input_amount": total_input,
            "output_currency": output_currency,
            "output_amount": total_output,
            "times": times,
            "new_balances": {
                "dust": ledger.dust_balance,
                "shard": ledger.shard_balance,
                "cuboid": ledger.cuboid_balance,
                "ele": ledger.ele_balance,
            },
        }
