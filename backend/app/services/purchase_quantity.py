"""Shared shop purchase quantity bounds."""

MAX_PURCHASE_QUANTITY = 9999


def normalize_purchase_quantity(quantity: int) -> int:
    """Return a safe purchase quantity or raise ValueError."""
    if not isinstance(quantity, int) or isinstance(quantity, bool):
        raise ValueError("quantity must be an integer")
    if quantity < 1 or quantity > MAX_PURCHASE_QUANTITY:
        raise ValueError(f"quantity must be between 1 and {MAX_PURCHASE_QUANTITY}")
    return quantity
