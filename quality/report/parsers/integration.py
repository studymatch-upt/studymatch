"""results.jsonl written by stages/20-integration.sh (one JSON object per call)."""
import json


def parse(path):
    records = []
    with open(path, encoding="utf-8") as fh:
        for number, line in enumerate(fh, 1):
            line = line.strip()
            if not line:
                continue
            try:
                records.append(json.loads(line))
            except ValueError as error:
                raise ValueError(f"{path}:{number}: not valid JSON ({error})") from None
    return records


def groups(records):
    """[{name, total, failed}] in the order the groups first appear."""
    out = {}
    for r in records:
        g = out.setdefault(r["group"], {"name": r["group"], "total": 0, "failed": 0})
        g["total"] += 1
        g["failed"] += r["verdict"] != "PASS"
    return list(out.values())
