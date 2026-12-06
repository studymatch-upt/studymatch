"""reviews.json written by tools/fetch_reviews.py."""
import json
import statistics
from datetime import datetime


def _hours(start, end):
    a = datetime.fromisoformat(start.replace("Z", "+00:00"))
    b = datetime.fromisoformat(end.replace("Z", "+00:00"))
    return (b - a).total_seconds() / 3600


def parse(path):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    prs = data.get("prs", [])
    hours = [_hours(p["created_at"], p["merged_at"]) for p in prs]
    for pr, h in zip(prs, hours):
        pr["hours_to_merge"] = round(h, 1)
    return {
        "repo": data.get("repo"),
        "since": (data.get("since") or "")[:10],
        "until": (data.get("until") or "")[:10],
        "merged": len(prs),
        "reviewed": sum(p["approvals"] >= 1 for p in prs),
        "median_hours_to_merge": round(statistics.median(hours), 1) if hours else None,
        "avg_comments": round(statistics.fmean(p["review_comments"] + p["comments"] for p in prs), 1) if prs else None,
        "prs": prs,
    }
