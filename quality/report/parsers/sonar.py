"""SonarQube Web API responses saved by stages/50-sonar.sh."""
import json
import os

RATINGS = {1: "A", 2: "B", 3: "C", 4: "D", 5: "E"}


def _load(path):
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def rating(value):
    """Sonar sends ratings as '1.0'..'5.0'; 1 = A (best), 5 = E."""
    try:
        return RATINGS.get(round(float(value)), "?")
    except (TypeError, ValueError):
        return None


def debt(minutes):
    """sqale_index (minutes) -> '3 h 20 min'. Sonar counts a day as 8 hours."""
    try:
        minutes = int(float(minutes))
    except (TypeError, ValueError):
        return None
    days, rest = divmod(minutes, 8 * 60)
    hours, mins = divmod(rest, 60)
    parts = [f"{days} d"] * bool(days) + [f"{hours} h"] * bool(hours) + [f"{mins} min"] * bool(mins or not (days or hours))
    return " ".join(parts)


def parse(directory):
    measures_doc = _load(os.path.join(directory, "measures.json"))
    if measures_doc is None:
        raise FileNotFoundError(os.path.join(directory, "measures.json"))
    measures = {m["metric"]: m.get("value") for m in measures_doc.get("component", {}).get("measures", [])
                if "value" in m}

    gate = _load(os.path.join(directory, "qualitygate.json")) or {}
    project_status = gate.get("projectStatus") or {}
    conditions = [
        {"metric": c.get("metricKey"), "status": c.get("status"), "actual": c.get("actualValue"),
         "comparator": c.get("comparator"), "threshold": c.get("errorThreshold")}
        for c in project_status.get("conditions") or []
    ]

    issues_doc = _load(os.path.join(directory, "issues.json")) or {}
    issues = []
    for issue in issues_doc.get("issues") or []:
        component = issue.get("component", "")
        location = component.split(":", 1)[-1].rsplit("/", 1)[-1]
        if issue.get("line"):
            location += f":{issue['line']}"
        severity = issue.get("severity")
        if not severity and issue.get("impacts"):
            severity = issue["impacts"][0].get("severity")
        issues.append({"severity": (severity or "").title(), "rule": issue.get("rule"),
                       "location": location, "message": issue.get("message")})

    files_doc = _load(os.path.join(directory, "files.json")) or {}
    files = []
    for component in files_doc.get("components") or []:
        values = {m["metric"]: m.get("value") for m in component.get("measures", [])}
        files.append({"name": component.get("path") or component.get("name"),
                      "complexity": values.get("complexity"),
                      "cognitive": values.get("cognitive_complexity")})

    return {
        "measures": measures,
        "gate": project_status.get("status"),  # OK / ERROR / NONE
        "conditions": conditions,
        "issues": issues,
        "issues_total": issues_doc.get("total"),
        "files": files,
    }
