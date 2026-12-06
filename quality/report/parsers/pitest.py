"""PIT mutations.xml (target/pit-reports/mutations.xml)."""
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict

DETECTED = {"KILLED", "TIMED_OUT", "MEMORY_ERROR", "RUN_ERROR"}


def parse(path):
    """-> {totals: {status: count}, generated, detected, score, strength, packages, survivors}

    score    = detected / generated              (PIT's "mutation score")
    strength = detected / (generated - NO_COVERAGE)  (PIT's "test strength")
    detected = KILLED + TIMED_OUT + MEMORY_ERROR + RUN_ERROR (or detected="true")
    """
    mutations = []
    for m in ET.parse(path).getroot().iter("mutation"):
        status = m.get("status", "")
        detected = m.get("detected")
        mutations.append({
            "status": status,
            "detected": detected == "true" if detected is not None else status in DETECTED,
            "class": m.findtext("mutatedClass", ""),
            "method": m.findtext("mutatedMethod", ""),
            "line": int(m.findtext("lineNumber", "0") or 0),
            "mutator": m.findtext("mutator", "").rsplit(".", 1)[-1],
            "description": m.findtext("description", ""),
        })
    generated = len(mutations)
    detected = sum(m["detected"] for m in mutations)
    totals = Counter(m["status"] for m in mutations)
    covered = generated - totals.get("NO_COVERAGE", 0)

    per_package = defaultdict(lambda: [0, 0])
    for m in mutations:
        package = m["class"].rsplit(".", 1)[0] if "." in m["class"] else "(default)"
        per_package[package][0] += m["detected"]
        per_package[package][1] += 1
    packages = sorted(([name, d / n] for name, (d, n) in per_package.items()), key=lambda p: -p[1])

    order = {"SURVIVED": 0, "NO_COVERAGE": 1}
    survivors = sorted((m for m in mutations if not m["detected"]),
                       key=lambda m: (order.get(m["status"], 2), m["class"], m["line"]))
    return {
        "totals": dict(totals),
        "generated": generated,
        "detected": detected,
        "score": detected / generated if generated else None,
        "strength": detected / covered if covered else None,
        "packages": packages,
        "survivors": survivors,
    }
