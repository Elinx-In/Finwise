"""Splitwise-style share calculation and balance simplification."""

from collections import defaultdict
from decimal import ROUND_DOWN, Decimal
from typing import Hashable, TypeVar

K = TypeVar("K", bound=Hashable)
CENT = Decimal("0.01")


class SplitError(ValueError):
    pass


def _distribute(amount: Decimal, weights: dict[K, Decimal]) -> dict[K, Decimal]:
    """Split `amount` in proportion to `weights`, rounded to cents, summing exactly to `amount`.
    Leftover cents go to the members with the largest rounding loss (ties: input order)."""
    total = sum(weights.values())
    if total <= 0:
        raise SplitError("weights must add up to more than zero")
    raw = {k: amount * w / total for k, w in weights.items()}
    shares = {k: v.quantize(CENT, rounding=ROUND_DOWN) for k, v in raw.items()}
    leftover = int(((amount - sum(shares.values())) / CENT).to_integral_value())
    order = sorted(weights, key=lambda k: raw[k] - shares[k], reverse=True)
    for k in order[:leftover]:
        shares[k] += CENT
    return shares


def compute_shares(amount: Decimal, split_type: str, values: dict[K, Decimal | None]) -> dict[K, Decimal]:
    """values: member -> number the user typed (ignored for 'equal')."""
    amount = Decimal(amount).quantize(CENT)
    if not values:
        raise SplitError("at least one member is needed")
    if split_type == "equal":
        return _distribute(amount, {k: Decimal(1) for k in values})
    nums = {k: Decimal(v) if v is not None else None for k, v in values.items()}
    if any(v is None or v < 0 for v in nums.values()):
        raise SplitError("every member needs a value of zero or more")
    if split_type == "exact":
        shares = {k: v.quantize(CENT) for k, v in nums.items()}
        if sum(shares.values()) != amount:
            raise SplitError(f"exact amounts add up to {sum(shares.values())}, not {amount}")
        return shares
    if split_type == "percent":
        if sum(nums.values()) != Decimal(100):
            raise SplitError(f"percentages add up to {sum(nums.values())}, not 100")
        return _distribute(amount, nums)
    if split_type == "shares":
        return _distribute(amount, nums)
    raise SplitError(f"unknown split type {split_type}")


def simplify_debts(net: dict[K, Decimal]) -> list[tuple[K, K, Decimal]]:
    """net > 0: member is owed money; net < 0: member owes. Returns (from, to, amount) transfers,
    matching the biggest debtor with the biggest creditor each time."""
    creditors = sorted(((v, k) for k, v in net.items() if v > 0), key=lambda x: x[0], reverse=True)
    debtors = sorted(((-v, k) for k, v in net.items() if v < 0), key=lambda x: x[0], reverse=True)
    transfers: list[tuple[K, K, Decimal]] = []
    ci = di = 0
    cred = [list(c) for c in creditors]
    debt = [list(d) for d in debtors]
    while ci < len(cred) and di < len(debt):
        pay = min(cred[ci][0], debt[di][0])
        if pay > 0:
            transfers.append((debt[di][1], cred[ci][1], pay))
        cred[ci][0] -= pay
        debt[di][0] -= pay
        if cred[ci][0] == 0:
            ci += 1
        if debt[di][0] == 0:
            di += 1
    return transfers


def net_balances(expenses, splits, settlements) -> dict[str, dict]:
    """Per-currency net balance per member.
    expenses: (expense_id, paid_by, amount, currency); splits: (expense_id, user_id, share);
    settlements: (from_user, to_user, amount, currency)."""
    net: dict[str, dict] = defaultdict(lambda: defaultdict(Decimal))
    currency_of = {}
    for eid, paid_by, amount, currency in expenses:
        net[currency][paid_by] += amount
        currency_of[eid] = currency
    for eid, user_id, share in splits:
        if eid in currency_of:
            net[currency_of[eid]][user_id] -= share
    for from_user, to_user, amount, currency in settlements:
        net[currency][from_user] += amount
        net[currency][to_user] -= amount
    return net
