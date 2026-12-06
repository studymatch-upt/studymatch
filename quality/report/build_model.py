#!/usr/bin/env python3
"""Build the report model (one JSON file) from the outputs of the quality stages.

    python3 build_model.py --output-dir quality/output --out quality/output/model.json
           [--thresholds quality/thresholds.json] [--findings quality/findings.json]
           [--baseline quality/baseline.json] [--write-baseline]

Reads quality/output/<stage>/status.json and each tool's files, applies the thresholds
and decides a status per section and an overall verdict. It never fails because a stage is
missing: that section becomes "not run" with the reason. make_report.py then renders the model.
"""
import argparse
import json
import os
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from parsers import contract, integration, jacoco, jmeter, junit, pitest, reviews, sonar  # noqa: E402
from parsers.util import ratio  # noqa: E402

STAGES = [  # (output folder, section key, title in the report)
    ("unit", "unit_tests", "Unit and regression tests"),
    ("unit", "coverage", "Code coverage (JaCoCo)"),
    ("integration", "integration", "Integration scenarios"),
    ("contract", "contract", "Contract tests (Schemathesis)"),
    ("performance", "performance", "Performance (JMeter)"),
    ("sonar", "sonar", "Static analysis (SonarQube)"),
    ("mutation", "mutation", "Mutation testing (PIT)"),
    ("reviews", "reviews", "Review process"),
]
RATING_ORDER = "ABCDE"
MAX_FAILURE_DETAILS = 20  # more failed calls are listed only in Appendix B


# ------------------------------------------------------------------------------------ helpers

def load_json(path, default=None):
    if not path or not os.path.exists(path):
        return default
    with open(path, encoding="utf-8") as fh:
        return json.load(fh)


def fmt_pct(value, digits=1):
    return "—" if value is None else f"{value * 100:.{digits}f}%"


def fmt_ms(value):
    if value is None:
        return "—"
    return f"{value:.1f} ms" if value < 10 else f"{value:,.0f} ms"


def worst(statuses):
    for status in ("fail", "warn", "pass"):
        if status in statuses:
            return status
    return "pass"


def stage_info(output_dir, stage):
    """status.json of a stage, or a synthetic "not run" when the stage didn't write one."""
    info = load_json(os.path.join(output_dir, stage, "status.json"))
    if info is None:
        return {"status": "skipped", "reason": "stage did not run (no status.json)", "finished_at": None}
    return info


def ran_at(info):
    value = info.get("finished_at")
    if not value:
        return None
    return datetime.fromisoformat(value.replace("Z", "+00:00")).strftime("%Y-%m-%d %H:%M UTC")


def base_section(info, sources):
    """Fields every section has. has_data=False means: print the reason instead of content."""
    skipped = info.get("status") == "skipped"
    return {
        "status": "not_run" if skipped else "pass",
        "has_data": False,
        "sources": sources,
        "ran_at": ran_at(info),
        "reason": info.get("reason") or "",
        "stage_status": info.get("status"),
        "findings": [],
    }


def no_data(section, reason):
    section.update(status="fail", has_data=False, reason=reason)
    return section


# ------------------------------------------------------------------------------- unit tests

def build_unit(output_dir, thresholds, baseline_path):
    info = stage_info(output_dir, "unit")
    s = base_section(info, "quality/output/unit/surefire/*.xml, quality/output/unit/failsafe/*.xml")
    if s["status"] == "not_run":
        return s, []
    unit_cases = junit.parse_dir(os.path.join(output_dir, "unit", "surefire"), "unit")
    it_cases = junit.parse_dir(os.path.join(output_dir, "unit", "failsafe"), "integration")
    cases = unit_cases + it_cases
    if not cases:
        return no_data(s, s["reason"] or "no test reports found"), []

    totals = []
    if unit_cases:
        totals.append({"kind": "Unit (Surefire, *Test)", **junit.summarize(unit_cases)})
    if it_cases:
        totals.append({"kind": "Integration (Failsafe, *IT)", **junit.summarize(it_cases)})
    classes = junit.by_class(cases)
    for c in classes:
        c["name"] = c["name"].replace("com.qs.groupmatcher.", "")
    failed = [c for c in cases if c["outcome"] in ("failure", "error")]
    statuses = ["fail" if failed else "pass"]

    regression = None
    baseline = load_json(baseline_path)
    if baseline:
        current = {c["id"]: c["outcome"] for c in cases}
        passing_before = set(baseline.get("passing_tests", []))
        regression = {
            "baseline_commit": baseline.get("commit", "?"),
            "baseline_date": baseline.get("date", "?"),
            "newly_failing": sorted(t for t in passing_before if current.get(t) in ("failure", "error")),
            "removed": sorted(t for t in passing_before if t not in current),
            "added": sorted(t for t in current if t not in passing_before and current[t] == "passed"),
            "coverage_delta": [],
        }
        if regression["newly_failing"]:
            statuses.append("fail")
        if regression["removed"]:
            statuses.append("warn")

    s.update(has_data=True, totals=totals, classes=classes,
             failed_tests=[{"id": c["id"].replace("com.qs.groupmatcher.", ""), "kind": c["kind"],
                            "outcome": c["outcome"], "message": c["message"]} for c in failed],
             regression=regression, status=worst(statuses),
             passed=sum(c["outcome"] == "passed" for c in cases), total=len(cases))
    return s, cases


# --------------------------------------------------------------------------------- coverage

def build_coverage(output_dir, thresholds, unit_section, baseline_path):
    info = stage_info(output_dir, "unit")
    s = base_section(info, "quality/output/unit/jacoco.xml")
    if s["status"] == "not_run":
        return s, None
    path = os.path.join(output_dir, "unit", "jacoco.xml")
    if not os.path.exists(path):
        return no_data(s, "jacoco.xml not found; is the jacoco 'report' goal bound to verify?"), None
    data = jacoco.parse(path)
    limits = thresholds.get("coverage", {})

    counters, statuses = [], []
    for name in jacoco.COUNTERS:
        c = data["totals"][name]
        limit = limits.get(name)
        value = ratio(c["covered"], c["missed"])
        status = None
        if limit is not None and value is not None:
            status = "pass" if value >= limit else "fail"
            statuses.append(status)
        counters.append({"name": name.title(), "key": name, "covered": c["covered"], "missed": c["missed"],
                         "ratio": value, "threshold": limit, "status": status})

    packages = []
    for p in data["packages"]:
        c = p["counters"]
        packages.append({
            "name": p["name"],
            "instr": ratio(c["INSTRUCTION"]["covered"], c["INSTRUCTION"]["missed"]),
            "branch": ratio(c["BRANCH"]["covered"], c["BRANCH"]["missed"]),
            "lines": [c["LINE"]["missed"], c["LINE"]["covered"] + c["LINE"]["missed"]],
            "methods": [c["METHOD"]["missed"], c["METHOD"]["covered"] + c["METHOD"]["missed"]],
            "classes": [c["CLASS"]["missed"], c["CLASS"]["covered"] + c["CLASS"]["missed"]],
            "cxty": [c["COMPLEXITY"]["missed"], c["COMPLEXITY"]["covered"] + c["COMPLEXITY"]["missed"]],
        })
    packages.sort(key=lambda p: (p["branch"] if p["branch"] is not None else 2, p["instr"] or 0))

    baseline = load_json(baseline_path)
    if baseline and unit_section.get("regression") is not None:
        drop_limit = thresholds.get("regression", {}).get("coverage_drop_pp", 1.0) / 100
        for c in counters:
            before = (baseline.get("coverage") or {}).get(c["key"])
            if before is None or c["ratio"] is None or c["key"] not in ("LINE", "BRANCH", "METHOD", "CLASS"):
                continue
            delta = c["ratio"] - before
            unit_section["regression"]["coverage_delta"].append([c["name"], delta])
            if delta < -drop_limit:
                unit_section["status"] = worst([unit_section["status"], "warn"])

    s.update(has_data=True, counters=counters, packages=packages,
             least_covered=jacoco.least_covered(data["classes"]),
             exclusions=limits.get("exclusions", []), status=worst(statuses))
    return s, {c["key"]: c["ratio"] for c in counters}


# ------------------------------------------------------------------------------ integration

def build_integration(output_dir):
    info = stage_info(output_dir, "integration")
    s = base_section(info, "quality/output/integration/results.jsonl")
    if s["status"] == "not_run":
        return s, []
    path = os.path.join(output_dir, "integration", "results.jsonl")
    if not os.path.exists(path) or os.path.getsize(path) == 0:
        return no_data(s, s["reason"] or "results.jsonl is missing or empty"), []
    records = integration.parse(path)
    failed = [r for r in records if r["verdict"] != "PASS"]
    s.update(
        has_data=True,
        status="fail" if failed else "pass",
        groups=integration.groups(records),
        total=len(records), failed=len(failed), passed=len(records) - len(failed),
        failures=[{"id": r["id"], "name": r["name"], "method": r["method"], "path": r["path"],
                   "body": r.get("request_body"), "expected": r["expected_status"],
                   "actual": r["actual_status"], "ms": r.get("duration_ms"),
                   "response": r.get("response_body") or ""} for r in failed[:MAX_FAILURE_DETAILS]],
        call_log=[[r["id"], r["group"], r["method"], r["path"], r["expected_status"],
                   r["actual_status"], r.get("duration_ms")] for r in records],
    )
    return s, records


# --------------------------------------------------------------------------------- contract

def build_contract(output_dir, thresholds, integration_records):
    info = stage_info(output_dir, "contract")
    d = os.path.join(output_dir, "contract")
    s = base_section(info, "quality/output/contract/report.json, junit.xml, openapi.json")
    if s["status"] == "not_run":
        return s
    report_path, junit_path = os.path.join(d, "report.json"), os.path.join(d, "junit.xml")
    if not os.path.exists(report_path):
        return no_data(s, s["reason"] or "report.json not found")
    report = contract.parse_report(report_path)
    operations = contract.parse_junit(junit_path) if os.path.exists(junit_path) else []
    endpoint_ops = [o for o in operations if o["name"].split(" ", 1)[0] in
                    ("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS")]

    coverage = None
    spec_path = os.path.join(d, "openapi.json")
    if os.path.exists(spec_path):
        spec_ops = contract.spec_operations(spec_path)
        by_st = {o["name"] for o in endpoint_ops} & set(spec_ops)
        by_scenarios = contract.match_calls(spec_ops, [(r["method"], r["path"]) for r in integration_records])
        coverage = {"spec_operations": len(spec_ops), "by_schemathesis": len(by_st),
                    "by_scenarios": len(by_scenarios) if integration_records else None,
                    "uncovered": sorted(set(spec_ops) - by_st - by_scenarios)}

    limit = thresholds.get("contract", {}).get("max_failures", 0)
    status = "fail" if report["unique_failures"] > limit or report["errors"] else "pass"
    s.update(
        has_data=True, status=status,
        version=report["version"], seed=report["seed"], checks=report["checks"], cases=report["cases"],
        phases=", ".join(f"{name} ({state})" for name, state in report["phases"].items()),
        operations_total=report["operations"].get("total"), operations_tested=report["operations"].get("tested"),
        unique_failures=report["unique_failures"], failure_types=report["failure_types"],
        codes_explainable=any(str(f["code"]).startswith("ST") for f in report["failure_types"]),
        run_errors=report["errors"],
        operations=[[o["name"], "fail" if o["status"] == "fail" else ("not_run" if o["status"] == "skipped" else "pass")]
                    for o in operations],
        failures=[{"operation": o["name"], "codes": o["codes"], "curl": o["curl"], "detail": o["detail"]}
                  for o in operations if o["status"] == "fail"],
        endpoint_coverage=coverage,
    )
    return s


# ------------------------------------------------------------------------------ performance

def build_performance(output_dir, thresholds):
    info = stage_info(output_dir, "performance")
    d = os.path.join(output_dir, "performance")
    s = base_section(info, "quality/output/performance/baseline.jtl, load.jtl, config.json")
    if s["status"] == "not_run":
        return s
    config = load_json(os.path.join(d, "config.json"))
    paths = {name: os.path.join(d, f"{name}.jtl") for name in ("baseline", "load")}
    if not config or not all(os.path.exists(p) for p in paths.values()):
        return no_data(s, s["reason"] or "config.json, baseline.jtl or load.jtl is missing")
    warmup = config.get("warmup_s", 30)
    runs = {name: jmeter.analyse(jmeter.read(p), warmup) for name, p in paths.items()}
    if not runs["baseline"] or not runs["load"] or not runs["baseline"]["overall"] or not runs["load"]["overall"]:
        return no_data(s, "a JTL file has no samples after the warm-up")
    b, l = runs["baseline"]["overall"], runs["load"]["overall"]
    limits = thresholds.get("performance", {})

    def row(name, key, fmt, mandatory=False):
        return {"name": name, "baseline": fmt(b[key]), "load": fmt(l[key]), "mandatory": mandatory}

    metrics = [
        {"name": "Samples (after warm-up)", "baseline": f"{b['samples']:,}", "load": f"{l['samples']:,}", "mandatory": False},
        row("Average response time", "avg_ms", fmt_ms, True),
        row("Median response time (p50)", "median_ms", fmt_ms, True),
        row("p90", "p90_ms", fmt_ms),
        row("p95 response time", "p95_ms", fmt_ms, True),
        row("p99", "p99_ms", fmt_ms),
        {"name": "Min / max", "baseline": f"{b['min_ms']} / {fmt_ms(b['max_ms'])}",
         "load": f"{l['min_ms']} / {fmt_ms(l['max_ms'])}", "mandatory": False},
        row("Standard deviation", "stdev_ms", fmt_ms),
        row("Throughput", "throughput", lambda v: f"{v:,.2f} req/s", True),
        row("Error rate", "error_rate", lambda v: f"{v * 100:.2f}%", True),
        {"name": "Received / sent", "baseline": f"{b['received_kbs']:.1f} / {b['sent_kbs']:.1f} KB/s",
         "load": f"{l['received_kbs']:.1f} / {l['sent_kbs']:.1f} KB/s", "mandatory": False},
    ]

    degradation = l["p95_ms"] / b["p95_ms"] if b["p95_ms"] else None
    p95_ok = l["p95_ms"] < limits.get("p95_ms", 500)
    err_ok = l["error_rate"] < limits.get("error_rate", 0.01)
    deg_limit = limits.get("degradation_ratio", 3.0)
    deg_status = "pass" if degradation is not None and degradation <= deg_limit else (
        "warn" if limits.get("degradation_soft", True) else "fail")
    acceptance = [
        ["p95 under load", f"< {limits.get('p95_ms', 500)} ms", fmt_ms(l["p95_ms"]), "pass" if p95_ok else "fail"],
        ["Error rate under load", f"< {limits.get('error_rate', 0.01) * 100:g}%", f"{l['error_rate'] * 100:.2f}%",
         "pass" if err_ok else "fail"],
        ["Degradation ratio", f"≤ {deg_limit:g}×" + (" (soft)" if limits.get("degradation_soft", True) else ""),
         f"{degradation:.1f}×" if degradation else "—", deg_status],
    ]

    endpoints = []
    for label, stats in sorted(runs["load"]["by_label"].items(), key=lambda kv: -kv[1]["samples"]):
        base = runs["baseline"]["by_label"].get(label)
        endpoints.append({
            "label": label,
            "share": f"{stats['samples'] / l['samples'] * 100:.0f}%",
            "baseline_p95_ms": base["p95_ms"] if base else 0,
            "load_p95_ms": stats["p95_ms"],
            "load_avg_ms": round(stats["avg_ms"]),
            "load_err": f"{stats['error_rate'] * 100:.2f}%",
        })
    runs_cfg = config.get("runs", {})
    scenarios = []
    for name, purpose in (("baseline", "reference without contention"), ("load", "expected busy usage")):
        r = runs_cfg.get(name, {})
        scenarios.append([name.title(), f"{r.get('users', '?')} user(s)", f"{r.get('rampup_s', '?')} s",
                          f"{warmup} s + {r.get('measured_s', '?')} s", f"{config.get('think_ms', '?')} ms", purpose])

    s.update(
        has_data=True,
        status=worst([a[3] for a in acceptance]),
        quick=bool(config.get("quick")),
        scenarios=scenarios, mix=config.get("mix", ""), metrics=metrics, acceptance=acceptance,
        degradation={"value": f"{degradation:.1f}×" if degradation else "—",
                     "formula": f"p95 load ÷ p95 baseline = {fmt_ms(l['p95_ms'])} ÷ {fmt_ms(b['p95_ms'])}"},
        endpoints=endpoints,
        errors_by_code=[[e["code"], e["count"], e["message"]] for e in runs["load"]["errors_by_code"]],
        timeseries={"interval_s": runs["load"]["window_s"], "warmup_s": warmup,
                    "baseline_p95_ms": runs["baseline"]["p95_series"], "load_p95_ms": runs["load"]["p95_series"]},
        load_p95=l["p95_ms"], baseline_p95=b["p95_ms"], load_error_rate=l["error_rate"], degradation_ratio=degradation,
    )
    return s


# ------------------------------------------------------------------------------------ sonar

MEASURE_ROWS = [
    ("ncloc", "Lines of code (ncloc)", "size reference"),
    ("complexity", "Cyclomatic complexity", "independent paths, summed over all methods"),
    ("cognitive_complexity", "Cognitive complexity", "how hard the code is to read; nesting weighs more"),
    ("duplicated_lines_density", "Duplicated lines", None),
    ("sqale_index", "Technical debt (sqale_index)", "estimated time to fix all code smells"),
    ("sqale_debt_ratio", "Debt ratio", "debt ÷ estimated development time"),
    ("code_smells", "Code smells", ""),
    ("bugs", "Bugs", ""),
    ("vulnerabilities", "Vulnerabilities", ""),
    ("coverage", "Coverage (imported from JaCoCo)", "should match section 3"),
]


def build_sonar(output_dir, thresholds):
    info = stage_info(output_dir, "sonar")
    s = base_section(info, "SonarQube Web API: quality/output/sonar/*.json")
    if s["status"] == "not_run":
        return s
    try:
        data = sonar.parse(os.path.join(output_dir, "sonar"))
    except FileNotFoundError:
        return no_data(s, s["reason"] or "measures.json not found")
    m = data["measures"]
    limits = thresholds.get("sonar", {})

    rows = []
    for key, label, note in MEASURE_ROWS:
        if key not in m:
            continue
        value = m[key]
        if key == "sqale_index":
            value = sonar.debt(value)
        elif key in ("duplicated_lines_density", "sqale_debt_ratio", "coverage"):
            value = f"{float(value):.1f}%"
        elif key in ("ncloc", "complexity", "cognitive_complexity"):
            value = f"{int(float(value)):,}"
        if key == "duplicated_lines_density":
            note = f"{m.get('duplicated_lines', '?')} lines in {m.get('duplicated_blocks', '?')} blocks"
        rows.append([label, value, note or ""])
    if "complexity" in m and m.get("functions"):
        per = float(m["complexity"]) / float(m["functions"])
        rows.insert(2, ["Cyclomatic complexity per method", f"{per:.1f}", f"{m['complexity']} ÷ {m['functions']} methods"])

    ratings = []
    for key, name, note in (("sqale_rating", "Maintainability", f"debt ratio {m.get('sqale_debt_ratio', '?')}%"),
                            ("reliability_rating", "Reliability", f"{m.get('bugs', '?')} bugs"),
                            ("security_rating", "Security", f"{m.get('vulnerabilities', '?')} vulnerabilities")):
        if key in m:
            ratings.append([name, sonar.rating(m[key]), note])

    statuses = []
    gate = {"OK": "Passed", "ERROR": "Failed"}.get(data["gate"], data["gate"] or "unknown")
    statuses.append("fail" if data["gate"] == "ERROR" else "pass")
    dup = float(m["duplicated_lines_density"]) if "duplicated_lines_density" in m else None
    if dup is not None and dup > limits.get("duplicated_lines_density", 3.0):
        statuses.append("fail")
    maint = sonar.rating(m.get("sqale_rating"))
    if maint and maint in RATING_ORDER and RATING_ORDER.index(maint) > RATING_ORDER.index(limits.get("maintainability_rating", "A")):
        statuses.append("fail")

    s.update(
        has_data=True, status=worst(statuses), quality_gate=gate,
        project_key=os.environ.get("SONAR_PROJECT_KEY", "studymatch-backend"),
        ratings=ratings, measures=rows,
        complex_classes=[[f["name"].rsplit("/", 1)[-1], f["complexity"], f["cognitive"]] for f in data["files"]],
        top_issues=[[i["severity"], i["rule"], i["location"], i["message"]] for i in data["issues"]],
        issues_total=data["issues_total"],
        duplication=dup, maintainability=maint, complexity=m.get("complexity"),
        cognitive=m.get("cognitive_complexity"),
        failed_conditions=[c for c in data["conditions"] if c["status"] == "ERROR"],
    )
    return s


# --------------------------------------------------------------------------------- mutation

def build_mutation(output_dir, thresholds):
    info = stage_info(output_dir, "mutation")
    s = base_section(info, "quality/output/mutation/mutations.xml")
    if s["status"] == "not_run":
        return s
    path = os.path.join(output_dir, "mutation", "mutations.xml")
    if not os.path.exists(path):
        return no_data(s, s["reason"] or "mutations.xml not found")
    data = pitest.parse(path)
    if not data["generated"]:
        return no_data(s, "PIT generated no mutants; check targetClasses in pom.xml")
    limit = thresholds.get("mutation", {}).get("score", 0.7)
    t = data["totals"]
    s.update(
        has_data=True, status="pass" if data["score"] >= limit else "fail",
        totals={"generated": data["generated"], "killed": t.get("KILLED", 0), "timed_out": t.get("TIMED_OUT", 0),
                "survived": t.get("SURVIVED", 0), "no_coverage": t.get("NO_COVERAGE", 0),
                "other": data["generated"] - sum(t.get(k, 0) for k in ("KILLED", "TIMED_OUT", "SURVIVED", "NO_COVERAGE"))},
        score=data["score"], test_strength=data["strength"], threshold=limit,
        convention=("Score = detected ÷ generated, where detected = killed + timed out (+ memory/run errors), "
                    "as PIT computes it. Test strength leaves out mutants on code no test reaches."),
        packages=[[name.replace("com.qs.groupmatcher.", "") or "(root)", score] for name, score in data["packages"]],
        survivors=[[m["class"].rsplit(".", 1)[-1], m["line"], m["mutator"].replace("Mutator", ""),
                    ("NO COVERAGE — " if m["status"] == "NO_COVERAGE" else "") + m["description"]]
                   for m in data["survivors"][:12]],
        survivors_total=len(data["survivors"]),
    )
    return s


# ---------------------------------------------------------------------------------- reviews

def build_reviews(output_dir, thresholds):
    info = stage_info(output_dir, "reviews")
    s = base_section(info, "GitHub REST API: quality/output/reviews/reviews.json")
    if s["status"] == "not_run":
        return s
    path = os.path.join(output_dir, "reviews", "reviews.json")
    if not os.path.exists(path):
        return no_data(s, s["reason"] or "reviews.json not found")
    data = reviews.parse(path)
    limit = thresholds.get("reviews", {}).get("reviewed_ratio", 1.0)
    reviewed_ratio = data["reviewed"] / data["merged"] if data["merged"] else None
    status = "warn" if reviewed_ratio is None else ("pass" if reviewed_ratio >= limit else "fail")
    s.update(
        has_data=True, status=status, repo=data["repo"],
        period=f"{data['since']} → {data['until']}",
        merged=data["merged"], reviewed=data["reviewed"], reviewed_ratio=reviewed_ratio,
        median_hours_to_merge=data["median_hours_to_merge"], avg_comments=data["avg_comments"],
        definition=("A PR counts as reviewed when it has at least one APPROVED review, submitted before the merge, "
                    "from someone other than its author (bots excluded)."),
        prs=[[p["number"], p["title"], p["approvals"], p["hours_to_merge"], p["review_comments"] + p["comments"]]
             for p in data["prs"]],
    )
    return s


# ---------------------------------------------------------------------------------- summary

def summary_rows(m, thresholds):
    rows = []

    def add(area, metric, value, threshold, status):
        rows.append({"area": area, "metric": metric, "value": value, "threshold": threshold, "status": status})

    def not_run(area, section):
        if section["status"] == "not_run":
            add(area, "Stage not run", "—", "—", "not_run")
            return True
        if not section["has_data"]:
            add(area, "Stage failed", "—", "—", "fail")
            return True
        return False

    u = m["unit_tests"]
    if not not_run("Unit & regression", u):
        add("Unit & regression", "Tests passed", f"{u['passed']} / {u['total']}", "all",
            "pass" if not u["failed_tests"] else "fail")
        if u["regression"] is not None:
            n = len(u["regression"]["newly_failing"])
            add("Unit & regression", "Tests failing that passed in the baseline", str(n), "0", "pass" if n == 0 else "fail")

    c = m["coverage"]
    if not not_run("Coverage (JaCoCo)", c):
        for counter in c["counters"]:
            if counter["threshold"] is not None:
                add("Coverage (JaCoCo)", f"{counter['name']} coverage", fmt_pct(counter["ratio"]),
                    f"≥ {counter['threshold'] * 100:g}%", counter["status"])

    i = m["integration"]
    if not not_run("Integration", i):
        add("Integration", "Scenario calls passed", f"{i['passed']} / {i['total']}", "all", i["status"])

    k = m["contract"]
    if not not_run("Contract (Schemathesis)", k):
        add("Contract (Schemathesis)", "Unique failures", str(k["unique_failures"]),
            f"≤ {thresholds.get('contract', {}).get('max_failures', 0)}", k["status"])
        ec = k.get("endpoint_coverage")
        if ec:
            covered = ec["spec_operations"] - len(ec["uncovered"])
            add("Contract (Schemathesis)", "API operations exercised by any test",
                f"{covered} / {ec['spec_operations']}", "all", "pass" if not ec["uncovered"] else "warn")

    p = m["performance"]
    if not not_run("Performance", p):
        for name, threshold, value, status in p["acceptance"]:
            add("Performance", name, value, threshold, status)

    q = m["sonar"]
    if not not_run("Static (SonarQube)", q):
        lim = thresholds.get("sonar", {})
        add("Static (SonarQube)", "Quality gate", q["quality_gate"], "Passed",
            "pass" if q["quality_gate"] == "Passed" else "fail")
        if q["maintainability"]:
            add("Static (SonarQube)", "Maintainability rating", q["maintainability"],
                f"{lim.get('maintainability_rating', 'A')} or better",
                "pass" if RATING_ORDER.index(q["maintainability"]) <= RATING_ORDER.index(lim.get("maintainability_rating", "A")) else "fail")
        if q["duplication"] is not None:
            add("Static (SonarQube)", "Duplicated lines", f"{q['duplication']:.1f}%",
                f"≤ {lim.get('duplicated_lines_density', 3.0):g}%",
                "pass" if q["duplication"] <= lim.get("duplicated_lines_density", 3.0) else "fail")
        if q["complexity"]:
            add("Static (SonarQube)", "Cyclomatic complexity (total)", f"{int(float(q['complexity'])):,}", "—", "info")
        if q["cognitive"]:
            add("Static (SonarQube)", "Cognitive complexity (total)", f"{int(float(q['cognitive'])):,}", "—", "info")

    t = m["mutation"]
    if not not_run("Mutation (PIT)", t):
        add("Mutation (PIT)", "Mutation score", fmt_pct(t["score"]), f"≥ {t['threshold'] * 100:g}%", t["status"])

    r = m["reviews"]
    if not not_run("Process", r):
        add("Process", "Merged PRs with an approving review",
            f"{fmt_pct(r['reviewed_ratio'], 0)} ({r['reviewed']} / {r['merged']})" if r["merged"] else "no merged PRs",
            f"≥ {thresholds.get('reviews', {}).get('reviewed_ratio', 1.0) * 100:g}%", r["status"])
    return rows


def verdict(rows):
    counts = {s: sum(r["status"] == s for r in rows) for s in ("fail", "warn", "not_run")}
    status = "fail" if counts["fail"] else ("warn" if counts["warn"] else "pass")
    parts = []
    if counts["fail"]:
        parts.append(f"{counts['fail']} check{'s' * (counts['fail'] > 1)} failed")
    if counts["warn"]:
        parts.append(f"{counts['warn']} warning{'s' * (counts['warn'] > 1)}")
    if counts["not_run"]:
        parts.append(f"{counts['not_run']} stage{'s' * (counts['not_run'] > 1)} not run")
    reason = "; ".join(parts) if parts else "Every check met its threshold."
    if status == "pass" and counts["not_run"]:
        reason = "All checks that ran met their thresholds; " + reason + "."
    return status, reason[0].upper() + reason[1:]


def tiles(m):
    def tile(label, value, sub):
        return {"label": label, "value": value, "sub": sub}

    out = []
    c = m["coverage"]
    for key in ("LINE", "BRANCH", "METHOD"):
        counter = next((x for x in c.get("counters", []) if x["key"] == key), None) if c["has_data"] else None
        out.append(tile(f"{key.title()} coverage", fmt_pct(counter["ratio"]) if counter else "—",
                        f"{counter['covered']} of {counter['covered'] + counter['missed']}" if counter else "not run"))
    u = m["unit_tests"]
    out.append(tile("Tests passed", f"{u['passed']} / {u['total']}" if u["has_data"] else "—",
                    "unit + integration" if u["has_data"] else "not run"))
    p = m["performance"]
    out.append(tile("p95 under load", fmt_ms(p["load_p95"]) if p["has_data"] else "—",
                    f"baseline {fmt_ms(p['baseline_p95'])}" if p["has_data"] else "not run"))
    t = m["mutation"]
    out.append(tile("Mutation score", fmt_pct(t["score"]) if t["has_data"] else "—",
                    f"threshold {fmt_pct(t['threshold'], 0)}" if t["has_data"] else "not run"))
    return out


# ------------------------------------------------------------------------------------- main

def build(output_dir, thresholds, findings, baseline_path):
    env = load_json(os.path.join(output_dir, "env.json"), {}) or {}
    m = {}
    m["unit_tests"], cases = build_unit(output_dir, thresholds, baseline_path)
    m["coverage"], coverage_ratios = build_coverage(output_dir, thresholds, m["unit_tests"], baseline_path)
    m["integration"], records = build_integration(output_dir)
    m["contract"] = build_contract(output_dir, thresholds, records)
    m["performance"] = build_performance(output_dir, thresholds)
    m["sonar"] = build_sonar(output_dir, thresholds)
    m["mutation"] = build_mutation(output_dir, thresholds)
    m["reviews"] = build_reviews(output_dir, thresholds)
    for key in ("coverage", "integration", "contract", "performance", "sonar", "mutation"):
        m[key]["findings"] = [f for f in (findings or {}).get(key, []) if f]

    rows = summary_rows(m, thresholds)
    status, reason = verdict(rows)
    m["summary"] = rows
    m["stages"] = [{"key": key, "title": title, "status": m[key]["status"], "ran_at": m[key]["ran_at"],
                    "reason": m[key]["reason"] if (m[key]["status"] == "not_run" or not m[key]["has_data"]) else ""}
                   for _, key, title in STAGES]
    m["environment"] = {"machine": env.get("machine", []), "tools": env.get("tools", [])}
    m["call_log"] = m["integration"].get("call_log", [])
    m["call_log_total"] = len(m["call_log"])
    commit = env.get("commit", "unknown") + (" (uncommitted changes)" if env.get("dirty") else "")
    m["meta"] = {
        "project": "StudyMatch",
        "title": "Software Quality Report",
        "subtitle": "Backend (Spring Boot) · automated quality pipeline",
        "sample": False,
        "sample_note": "",
        "commit": commit,
        "branch": env.get("branch", "unknown"),
        "generated_at": env.get("generated_at") or datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "run_id": os.path.basename(os.path.abspath(output_dir)),
        "verdict": status,
        "verdict_reason": reason,
        "tiles": tiles(m),
    }
    baseline_data = None
    if m["unit_tests"]["has_data"] and coverage_ratios:
        baseline_data = {
            "commit": env.get("commit", "unknown"),
            "date": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "passing_tests": sorted(c["id"] for c in cases if c["outcome"] == "passed"),
            "coverage": {k: v for k, v in coverage_ratios.items() if k in ("LINE", "BRANCH", "METHOD", "CLASS")},
        }
    return m, baseline_data


def main(argv=None):
    here = os.path.dirname(os.path.abspath(__file__))
    quality = os.path.dirname(here)
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--output-dir", default=os.path.join(quality, "output"))
    parser.add_argument("--out", help="model JSON to write (default: <output-dir>/model.json)")
    parser.add_argument("--thresholds", default=os.path.join(quality, "thresholds.json"))
    parser.add_argument("--findings", default=os.path.join(quality, "findings.json"))
    parser.add_argument("--baseline", default=os.path.join(quality, "baseline.json"))
    parser.add_argument("--write-baseline", action="store_true",
                        help="after building, save this run's passing tests and coverage as the new baseline")
    args = parser.parse_args(argv)

    thresholds = load_json(args.thresholds, {})
    model, baseline_data = build(args.output_dir, thresholds, load_json(args.findings, {}), args.baseline)
    out = args.out or os.path.join(args.output_dir, "model.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump(model, fh, indent=2, ensure_ascii=False)
    print(f"Model written to {out} (verdict: {model['meta']['verdict'].upper()} — {model['meta']['verdict_reason']})")

    if args.write_baseline:
        if baseline_data is None:
            sys.exit("cannot write a baseline: the unit stage has no results in this run")
        if model["unit_tests"]["failed_tests"]:
            sys.exit("refusing to write a baseline from a run with failing tests")
        with open(args.baseline, "w", encoding="utf-8") as fh:
            json.dump(baseline_data, fh, indent=2)
        print(f"Baseline written to {args.baseline} ({len(baseline_data['passing_tests'])} passing tests)")


if __name__ == "__main__":
    main()
