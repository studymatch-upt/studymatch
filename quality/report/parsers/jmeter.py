"""JMeter results in CSV format (.jtl), as written by stages/40-performance.sh."""
import csv
import statistics
from collections import Counter, defaultdict

from .util import percentile


def read(path):
    """-> list of samples {t (ms since epoch, request start), ms (elapsed), label, code, ok, bytes, sent, message}."""
    samples = []
    with open(path, newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            try:
                samples.append({
                    "t": int(row["timeStamp"]),
                    "ms": int(row["elapsed"]),
                    "label": row["label"],
                    "code": row.get("responseCode", ""),
                    "ok": row.get("success", "").lower() == "true",
                    "bytes": int(row.get("bytes") or 0),
                    "sent": int(row.get("sentBytes") or 0),
                    "message": row.get("responseMessage") or row.get("failureMessage") or "",
                })
            except (KeyError, ValueError):
                continue  # a malformed line (e.g. a truncated last line) is ignored
    return samples


def stats(samples, duration_s):
    """Statistics of one set of samples over a window of `duration_s` seconds."""
    if not samples:
        return None
    times = sorted(s["ms"] for s in samples)
    n = len(times)
    errors = sum(not s["ok"] for s in samples)
    return {
        "samples": n,
        "avg_ms": statistics.fmean(times),
        "median_ms": percentile(times, 50),
        "p90_ms": percentile(times, 90),
        "p95_ms": percentile(times, 95),
        "p99_ms": percentile(times, 99),
        "min_ms": times[0],
        "max_ms": times[-1],
        "stdev_ms": statistics.pstdev(times) if n > 1 else 0.0,
        "throughput": n / duration_s if duration_s > 0 else None,
        "error_rate": errors / n,
        "errors": errors,
        "received_kbs": sum(s["bytes"] for s in samples) / 1024 / duration_s if duration_s > 0 else None,
        "sent_kbs": sum(s["sent"] for s in samples) / 1024 / duration_s if duration_s > 0 else None,
    }


def analyse(samples, warmup_s, window_s=5):
    """Split warm-up from the measured part and compute everything the report needs.

    Warm-up = requests that STARTED in the first `warmup_s` seconds after the first request.
    The measured window runs from the end of the warm-up to the end of the last request.
    """
    if not samples:
        return None
    t0 = min(s["t"] for s in samples)
    cut = t0 + warmup_s * 1000
    measured = [s for s in samples if s["t"] >= cut]
    end = max(s["t"] + s["ms"] for s in samples)
    duration_s = max((end - cut) / 1000, 0.001)

    labels = defaultdict(list)
    for s in measured:
        labels[s["label"]].append(s)
    error_codes = Counter((s["code"], s["message"]) for s in measured if not s["ok"])

    windows = defaultdict(list)
    for s in samples:
        windows[(s["t"] - t0) // (window_s * 1000)].append(s["ms"])
    last = max(windows) if windows else -1
    series = [percentile(sorted(windows[i]), 95) if windows.get(i) else None for i in range(last + 1)]

    return {
        "overall": stats(measured, duration_s),
        "by_label": {label: stats(group, duration_s) for label, group in labels.items()},
        "errors_by_code": [{"code": code, "message": message, "count": count}
                           for (code, message), count in error_codes.most_common()],
        "warmup_samples": len(samples) - len(measured),
        "duration_s": duration_s,
        "p95_series": series,
        "window_s": window_s,
    }
