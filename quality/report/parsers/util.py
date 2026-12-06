"""Small helpers shared by the parsers."""
import math


def ratio(covered, missed):
    total = covered + missed
    return covered / total if total else None


def percentile(sorted_values, p):
    """Nearest-rank percentile of an already sorted list (p in 0..100).

    Nearest rank: the smallest value such that at least p% of the values are <= it.
    It always returns a value that was actually measured (no interpolation).
    """
    if not sorted_values:
        return None
    rank = max(1, math.ceil(p / 100 * len(sorted_values)))
    return sorted_values[rank - 1]


def truncate(text, limit):
    text = text or ""
    return text if len(text) <= limit else text[:limit] + f"\n… truncated ({len(text)} characters)"
