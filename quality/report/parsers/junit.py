"""Surefire / Failsafe XML reports (TEST-*.xml)."""
import glob
import os
import xml.etree.ElementTree as ET

from .util import truncate


def parse_dir(directory, kind):
    """All TEST-*.xml files in `directory` -> list of test cases.

    Each case: {id, classname, name, kind, time_s, outcome, message}
    outcome is "passed", "failure", "error" or "skipped".
    """
    cases = []
    for path in sorted(glob.glob(os.path.join(directory, "TEST-*.xml"))):
        root = ET.parse(path).getroot()
        suites = [root] if root.tag == "testsuite" else root.iter("testsuite")
        for suite in suites:
            for case in suite.iter("testcase"):
                outcome, message = "passed", ""
                for tag in ("failure", "error", "skipped"):
                    element = case.find(tag)
                    if element is not None:
                        outcome = tag
                        message = element.get("message") or (element.text or "").strip()
                        break
                classname = case.get("classname") or suite.get("name", "")
                name = case.get("name", "")
                cases.append({
                    "id": f"{classname}#{name}",
                    "classname": classname,
                    "name": name,
                    "kind": kind,
                    "time_s": float(case.get("time") or 0),
                    "outcome": outcome,
                    "message": truncate(message, 600),
                })
    return cases


def summarize(cases):
    """Totals of a list of cases: tests, failures, errors, skipped, time_s."""
    return {
        "tests": len(cases),
        "failures": sum(c["outcome"] == "failure" for c in cases),
        "errors": sum(c["outcome"] == "error" for c in cases),
        "skipped": sum(c["outcome"] == "skipped" for c in cases),
        "time_s": round(sum(c["time_s"] for c in cases), 2),
    }


def by_class(cases):
    """Per test class totals, in order of first appearance."""
    classes = {}
    for case in cases:
        classes.setdefault((case["classname"], case["kind"]), []).append(case)
    return [{"name": name, "kind": kind, **summarize(group)} for (name, kind), group in classes.items()]
