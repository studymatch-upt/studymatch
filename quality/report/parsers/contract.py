"""Schemathesis outputs: report.json (run summary), junit.xml (per operation) and the
OpenAPI spec the run used (openapi.json)."""
import json
import re
import xml.etree.ElementTree as ET

from .util import truncate

HTTP_METHODS = ("get", "post", "put", "patch", "delete", "head", "options")


def parse_report(path):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    checks = "all"
    match = re.search(r"(?:--checks|-c)[ =](\S+)", data.get("command", ""))
    if match:
        checks = match.group(1)
    return {
        "version": data.get("schemathesis_version"),
        "seed": data.get("seed"),
        "checks": checks,
        "phases": {name: phase.get("status") for name, phase in (data.get("phases") or {}).items()},
        "operations": data.get("operations") or {},
        "cases": (data.get("test_cases") or {}).get("generated", 0),
        "unique_failures": (data.get("test_cases") or {}).get("unique_failures", 0),
        "failure_types": [
            # "code" (ST101...) exists from Schemathesis 4.31; older 4.x only has "type" (ServerError...)
            {"code": f.get("code") or f.get("type"), "title": f.get("title"), "severity": f.get("severity"),
             "count": f.get("count", 0), "operations": f.get("operations", [])}
            for f in data.get("failures") or []
        ],
        "errors": [str(e)[:300] for e in data.get("errors") or []],
    }


def parse_junit(path):
    """-> [{name, status ("pass"|"fail"|"skipped"), codes, curl, detail}] one per operation."""
    operations = []
    for case in ET.parse(path).getroot().iter("testcase"):
        failure = case.find("failure")
        if failure is None:
            failure = case.find("error")
        skipped = case.find("skipped") is not None
        text = (failure.text or "") if failure is not None else ""
        curl = next((line.strip() for line in text.splitlines() if line.strip().startswith("curl ")), "")
        operations.append({
            "name": case.get("name", ""),
            "status": "fail" if failure is not None else ("skipped" if skipped else "pass"),
            "codes": failure.get("message", "") if failure is not None else "",
            "curl": curl,
            "detail": truncate(text.strip(), 1500),
        })
    return operations


def spec_operations(path):
    """['GET /api/users', ...] from an OpenAPI document."""
    with open(path, encoding="utf-8") as fh:
        spec = json.load(fh)
    return [f"{method.upper()} {route}"
            for route, item in (spec.get("paths") or {}).items()
            for method in item if method in HTTP_METHODS]


def _template_regex(route):
    return re.compile("^" + re.sub(r"\\\{[^/]+?\\\}", "[^/]+", re.escape(route)) + "$")


def match_calls(operations, calls):
    """Which spec operations were exercised by (method, path) calls. Query strings are ignored."""
    compiled = []
    for op in operations:
        method, route = op.split(" ", 1)
        compiled.append((op, method, _template_regex(route)))
    hit = set()
    for method, path in calls:
        path = path.split("?", 1)[0]
        for op, op_method, regex in compiled:
            if op_method == method.upper() and regex.match(path):
                hit.add(op)
                break
    return hit
