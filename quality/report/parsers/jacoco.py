"""JaCoCo XML report (target/site/jacoco/jacoco.xml)."""
import os
import xml.etree.ElementTree as ET

from .util import ratio

COUNTERS = ["INSTRUCTION", "LINE", "BRANCH", "METHOD", "CLASS", "COMPLEXITY"]


def _counters(element):
    """Only the element's own <counter> children (not those of nested packages/classes)."""
    found = {c.get("type"): (int(c.get("covered")), int(c.get("missed"))) for c in element.findall("counter")}
    return {name: {"covered": found.get(name, (0, 0))[0], "missed": found.get(name, (0, 0))[1]} for name in COUNTERS}


def _common_prefix(names):
    if not names:
        return ""
    prefix = os.path.commonprefix([n + "/" for n in names])
    return prefix[: prefix.rfind("/") + 1] if "/" in prefix else ""


def parse(path):
    """-> {totals, packages, classes}. Every counter is {"covered", "missed"}.

    Package and class names are shown relative to the common package prefix,
    e.g. com/qs/groupmatcher/service/profile -> service.profile
    """
    root = ET.parse(path).getroot()
    packages = root.findall("package")
    prefix = _common_prefix([p.get("name") for p in packages])

    def short(name):
        if name + "/" == prefix:
            return "(root)"
        rest = name[len(prefix):] if name.startswith(prefix) else name
        return rest.replace("/", ".") or "(root)"

    out_packages, out_classes = [], []
    for package in packages:
        out_packages.append({"name": short(package.get("name")), "counters": _counters(package)})
        for cls in package.findall("class"):
            out_classes.append({"name": short(cls.get("name")), "counters": _counters(cls)})
    return {"totals": _counters(root), "packages": out_packages, "classes": out_classes}


def least_covered(classes, limit=10):
    """Classes with missed lines or branches, worst first (most missed lines, then branches)."""
    rows = []
    for cls in classes:
        c = cls["counters"]
        if c["LINE"]["missed"] == 0 and c["BRANCH"]["missed"] == 0:
            continue
        if "$" in cls["name"].rsplit(".", 1)[-1] and c["LINE"]["missed"] == 0:
            continue  # inner/anonymous class with only branch gaps: shown through its outer class
        rows.append({
            "name": cls["name"],
            "line": ratio(c["LINE"]["covered"], c["LINE"]["missed"]),
            "branch": ratio(c["BRANCH"]["covered"], c["BRANCH"]["missed"]),
            "missed_lines": c["LINE"]["missed"],
            "missed_branches": c["BRANCH"]["missed"],
            "missed_methods": c["METHOD"]["missed"],
        })
    rows.sort(key=lambda r: (-r["missed_lines"], -r["missed_branches"], r["name"]))
    return rows[:limit]
