from decimal import Decimal

import pytest

from app.services.splits import SplitError, compute_shares, simplify_debts

D = Decimal


def test_equal_split_puts_leftover_cent_on_someone():
    shares = compute_shares(D("100"), "equal", {"a": None, "b": None, "c": None})
    assert sorted(shares.values()) == [D("33.33"), D("33.33"), D("33.34")]
    assert sum(shares.values()) == D("100.00")


def test_exact_must_match_total():
    assert compute_shares(D("50"), "exact", {"a": D("20"), "b": D("30")}) == {"a": D("20.00"), "b": D("30.00")}
    with pytest.raises(SplitError):
        compute_shares(D("50"), "exact", {"a": D("20"), "b": D("20")})


def test_percent_and_shares():
    assert compute_shares(D("200"), "percent", {"a": D("25"), "b": D("75")}) == {"a": D("50.00"), "b": D("150.00")}
    with pytest.raises(SplitError):
        compute_shares(D("200"), "percent", {"a": D("25"), "b": D("70")})
    shares = compute_shares(D("10"), "shares", {"a": D("1"), "b": D("2")})
    assert shares == {"a": D("3.33"), "b": D("6.67")}


def test_simplify_debts():
    transfers = simplify_debts({"a": D("60"), "b": D("-40"), "c": D("-20")})
    assert transfers == [("b", "a", D("40")), ("c", "a", D("20"))]
