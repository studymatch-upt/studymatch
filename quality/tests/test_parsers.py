"""Tests for the report parsers and the model builder.

    quality/.venv/bin/python -m pytest quality/tests -q

The fixtures in tests/fixtures/output/ are a made-up quality/output/ folder in the real
formats (regenerate with tests/fixtures/make_fixtures.py). The Schemathesis files are real
Schemathesis 4.35 output against a small fake API.
"""
import json
import os
import shutil
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
QUALITY = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(QUALITY, "report"))
sys.path.insert(0, os.path.join(QUALITY, "tools"))

import build_model  # noqa: E402
from parsers import contract, integration, jacoco, jmeter, junit, pitest, reviews, sonar  # noqa: E402
from parsers.util import percentile, ratio  # noqa: E402

FIXTURES = os.path.join(HERE, "fixtures", "output")
THRESHOLDS = os.path.join(QUALITY, "thresholds.json")


def fixture(*parts):
    return os.path.join(FIXTURES, *parts)


# ------------------------------------------------------------------------------------ util

class TestPercentile:
    def test_nearest_rank_on_one_to_ten(self):
        values = list(range(1, 11))
        assert percentile(values, 50) == 5
        assert percentile(values, 90) == 9
        assert percentile(values, 95) == 10
        assert percentile(values, 100) == 10

    def test_always_returns_a_measured_value(self):
        assert percentile([7], 95) == 7
        assert percentile([10, 20], 50) == 10

    def test_empty_list(self):
        assert percentile([], 95) is None


def test_ratio_handles_zero_total():
    assert ratio(0, 0) is None
    assert ratio(3, 1) == 0.75


# ----------------------------------------------------------------------------------- junit

class TestJunit:
    def test_reads_outcomes(self):
        cases = junit.parse_dir(fixture("unit", "surefire"), "unit")
        outcomes = {c["name"]: c["outcome"] for c in cases}
        assert outcomes["updateGradeChangesOnlyTheGrade"] == "failure"
        assert outcomes["notYetImplemented"] == "skipped"
        assert outcomes["addRejectsTheSameAttemptTwice"] == "passed"
        assert len(cases) == 15

    def test_failure_message_and_id(self):
        cases = junit.parse_dir(fixture("unit", "surefire"), "unit")
        failed = next(c for c in cases if c["outcome"] == "failure")
        assert failed["message"] == "expected: 16.5 but was: 16.0"
        assert failed["id"] == "com.qs.groupmatcher.service.EnrollmentServiceTest#updateGradeChangesOnlyTheGrade"

    def test_skipped_is_not_counted_as_passed(self):
        totals = junit.summarize(junit.parse_dir(fixture("unit", "surefire"), "unit"))
        assert totals == {"tests": 15, "failures": 1, "errors": 0, "skipped": 1, "time_s": pytest.approx(0.29, abs=0.01)}

    def test_missing_directory_gives_no_cases(self, tmp_path):
        assert junit.parse_dir(str(tmp_path / "nope"), "unit") == []


# ---------------------------------------------------------------------------------- jacoco

class TestJacoco:
    def test_report_totals_come_from_the_report_level_counters(self):
        data = jacoco.parse(fixture("unit", "jacoco.xml"))
        assert data["totals"]["LINE"] == {"covered": 95, "missed": 10}
        assert data["totals"]["BRANCH"] == {"covered": 15, "missed": 5}
        assert data["totals"]["METHOD"] == {"covered": 27, "missed": 5}

    def test_package_names_are_relative_and_root_is_named(self):
        names = [p["name"] for p in jacoco.parse(fixture("unit", "jacoco.xml"))["packages"]]
        assert names == ["model", "service", "seed", "(root)"]

    def test_method_counters_are_not_mixed_into_class_totals(self):
        classes = {c["name"]: c for c in jacoco.parse(fixture("unit", "jacoco.xml"))["classes"]}
        assert classes["seed.DemoAcademicDataRunner"]["counters"]["INSTRUCTION"] == {"covered": 0, "missed": 8}

    def test_least_covered_sorted_by_missed_lines(self):
        rows = jacoco.least_covered(jacoco.parse(fixture("unit", "jacoco.xml"))["classes"])
        assert rows[0]["name"] == "seed.DemoAcademicDataRunner"
        assert all(r["missed_lines"] or r["missed_branches"] for r in rows)


# ----------------------------------------------------------------------------- integration

def test_integration_groups_keep_order_and_count_failures():
    records = integration.parse(fixture("integration", "results.jsonl"))
    groups = integration.groups(records)
    assert [g["name"] for g in groups][:2] == ["Users", "Students (2.1)"]
    assert sum(g["failed"] for g in groups) == 1
    assert sum(g["total"] for g in groups) == 12


def test_integration_rejects_a_broken_line(tmp_path):
    path = tmp_path / "results.jsonl"
    path.write_text('{"id": 1}\nnot json\n')
    with pytest.raises(ValueError, match=":2:"):
        integration.parse(str(path))


def test_jsonl_append_escapes_quotes_and_newlines(tmp_path):
    import jsonl_append
    body = tmp_path / "body.txt"
    body.write_text('{"detail": "a \\"quoted\\" value"}\nline 2 <b>&</b>')
    out = tmp_path / "out.jsonl"
    jsonl_append.main(["x", str(out), "7", "Group", 'name "with" quotes', "POST", "/api/x?a=1&b=2",
                       "201", "400", "0.0123", "", '{"a":"b"}', str(body)])
    record = json.loads(out.read_text())
    assert record["verdict"] == "FAIL"
    assert record["duration_ms"] == 12.3
    assert record["name"] == 'name "with" quotes'
    assert record["response_body"].startswith('{"detail"')
    assert record["location"] is None


# -------------------------------------------------------------------------------- contract

class TestContract:
    def test_report_summary(self):
        report = contract.parse_report(fixture("contract", "report.json"))
        assert report["seed"] == 42
        assert report["version"] == "4.35.0"
        assert report["cases"] > 0
        assert {f["code"] for f in report["failure_types"]} == {"ST101", "ST103", "ST901"}

    def test_report_from_schemathesis_4_30_uses_the_failure_type(self):
        # 4.30.1 is the newest release for Python 3.10 (Ubuntu 22.04 / Mint 21); it has no "code" field
        report = contract.parse_report(os.path.join(HERE, "fixtures", "contract-4.30", "report.json"))
        assert report["version"] == "4.30.1"
        assert {f["code"] for f in report["failure_types"]} == {"ServerError", "CustomFailure", "UndefinedStatusCode"}
        ops = {o["name"]: o["status"] for o in contract.parse_junit(os.path.join(HERE, "fixtures", "contract-4.30", "junit.xml"))}
        assert ops["POST /api/course-units"] == "fail"

    def test_junit_operations_and_reproduction(self):
        ops = {o["name"]: o for o in contract.parse_junit(fixture("contract", "junit.xml"))}
        assert ops["POST /api/course-units"]["status"] == "fail"
        assert ops["POST /api/course-units"]["curl"].startswith("curl -X POST")
        assert ops["GET /api/course-units"]["status"] == "pass"

    def test_spec_operations(self):
        assert sorted(contract.spec_operations(fixture("contract", "openapi.json"))) == [
            "GET /api/course-units", "GET /api/course-units/{id}", "POST /api/course-units"]

    def test_match_calls_uses_path_templates_and_ignores_query(self):
        ops = ["GET /api/students/{id}/profile", "GET /api/students", "PUT /api/students/{id}"]
        hit = contract.match_calls(ops, [("GET", "/api/students/15/profile"), ("GET", "/api/students?search=x"),
                                         ("POST", "/api/students/15")])
        assert hit == {"GET /api/students/{id}/profile", "GET /api/students"}

    def test_template_does_not_match_extra_segments(self):
        assert contract.match_calls(["GET /api/students/{id}"], [("GET", "/api/students/1/profile")]) == set()


# ---------------------------------------------------------------------------------- jmeter

def write_jtl(path, rows):
    header = "timeStamp,elapsed,label,responseCode,responseMessage,threadName,dataType,success,failureMessage,bytes,sentBytes,grpThreads,allThreads,URL,Latency,IdleTime,Connect"
    lines = [header] + [f"{t},{ms},{label},{code},msg,T 1-1,text,{str(ok).lower()},,1024,512,1,1,http://x,1,0,0"
                        for t, ms, label, code, ok in rows]
    path.write_text("\n".join(lines) + "\n")


class TestJmeter:
    def test_warmup_is_excluded_and_stats_are_exact(self, tmp_path):
        p = tmp_path / "run.jtl"
        t0 = 1_000_000
        rows = [(t0, 900, "A", 200, True)]                                   # warm-up, ignored
        rows += [(t0 + 10_000 + i * 1000, ms, "A", 200, True) for i, ms in enumerate(range(10, 110, 10))]
        rows += [(t0 + 21_000, 50, "B", 500, False)]
        write_jtl(p, rows)
        result = jmeter.analyse(jmeter.read(str(p)), warmup_s=5)
        s = result["overall"]
        assert result["warmup_samples"] == 1
        assert s["samples"] == 11
        assert s["min_ms"] == 10 and s["max_ms"] == 100
        assert s["median_ms"] == 50          # nearest rank of 11 values: 6th = 50
        assert s["p95_ms"] == 100
        assert s["errors"] == 1
        assert s["error_rate"] == pytest.approx(1 / 11)
        # window: from t0+5s to the end of the last request (t0+21s+50ms) = 16.05 s
        assert s["throughput"] == pytest.approx(11 / 16.05)
        assert result["by_label"]["B"]["samples"] == 1
        assert result["errors_by_code"] == [{"code": "500", "message": "msg", "count": 1}]

    def test_empty_windows_are_none_in_the_series(self, tmp_path):
        p = tmp_path / "run.jtl"
        write_jtl(p, [(0, 10, "A", 200, True), (12_000, 20, "A", 200, True)])
        assert jmeter.analyse(jmeter.read(str(p)), warmup_s=0)["p95_series"] == [10, None, 20]

    def test_truncated_last_line_is_ignored(self, tmp_path):
        p = tmp_path / "run.jtl"
        write_jtl(p, [(0, 10, "A", 200, True)])
        p.write_text(p.read_text() + "12345,ab")
        assert len(jmeter.read(str(p))) == 1

    def test_fixture_load_is_slower_than_baseline(self):
        b = jmeter.analyse(jmeter.read(fixture("performance", "baseline.jtl")), 30)["overall"]
        l = jmeter.analyse(jmeter.read(fixture("performance", "load.jtl")), 30)["overall"]
        assert l["p95_ms"] > b["p95_ms"]
        assert l["throughput"] > b["throughput"]


# ----------------------------------------------------------------------------------- sonar

class TestSonar:
    def test_ratings_and_debt(self):
        assert sonar.rating("1.0") == "A" and sonar.rating("3.0") == "C" and sonar.rating(None) is None
        assert sonar.debt("200") == "3 h 20 min"
        assert sonar.debt("0") == "0 min"
        assert sonar.debt("1000") == "2 d 40 min"

    def test_parse_fixture(self):
        data = sonar.parse(fixture("sonar"))
        assert data["gate"] == "OK"
        assert data["measures"]["complexity"] == "268"
        assert "new_coverage" not in data["measures"]          # new-code values have no plain "value"
        assert data["issues"][0]["location"] == "ProfileCalculator.java:58"
        assert data["issues"][2]["severity"] == "Low"          # impacts used when severity is absent
        assert data["files"][0]["complexity"] == "22"

    def test_missing_measures_raises(self, tmp_path):
        with pytest.raises(FileNotFoundError):
            sonar.parse(str(tmp_path))


# ---------------------------------------------------------------------------------- pitest

def test_pitest_score_and_strength():
    data = pitest.parse(fixture("mutation", "mutations.xml"))
    assert data["generated"] == 27
    assert data["detected"] == 22                       # 21 killed + 1 timed out
    assert data["score"] == pytest.approx(22 / 27)
    assert data["strength"] == pytest.approx(22 / 25)   # 2 NO_COVERAGE left out
    assert data["survivors"][0]["status"] == "SURVIVED"
    assert data["survivors"][-1]["status"] == "NO_COVERAGE"
    assert data["survivors"][0]["mutator"] == "ConditionalsBoundaryMutator"


# --------------------------------------------------------------------------------- reviews

def test_reviews_metrics():
    data = reviews.parse(fixture("reviews", "reviews.json"))
    assert (data["merged"], data["reviewed"]) == (3, 2)
    assert data["median_hours_to_merge"] == 18.0
    assert data["prs"][2]["hours_to_merge"] == 1.0


def test_fetch_reviews_counts_only_valid_approvals(monkeypatch):
    import fetch_reviews
    pulls = [{"number": 5, "title": "x", "user": {"login": "ana", "type": "User"},
              "created_at": "2026-12-01T10:00:00Z", "merged_at": "2026-12-02T10:00:00Z",
              "updated_at": "2026-12-02T10:00:00Z"},
             {"number": 6, "title": "bump", "user": {"login": "dependabot[bot]", "type": "Bot"},
              "created_at": "2026-12-01T10:00:00Z", "merged_at": "2026-12-02T10:00:00Z",
              "updated_at": "2026-12-02T10:00:00Z"}]
    reviews_5 = [{"state": "APPROVED", "user": {"login": "ana", "type": "User"}, "submitted_at": "2026-12-02T09:00:00Z"},
                 {"state": "APPROVED", "user": {"login": "bruno", "type": "User"}, "submitted_at": "2026-12-02T09:00:00Z"},
                 {"state": "APPROVED", "user": {"login": "carla", "type": "User"}, "submitted_at": "2026-12-03T09:00:00Z"},
                 {"state": "COMMENTED", "user": {"login": "diogo", "type": "User"}, "submitted_at": "2026-12-02T09:00:00Z"}]

    def fake_get(path, token):
        if "/pulls?state=closed" in path:
            return pulls if path.endswith("&page=1") else []
        if path.endswith("/reviews?per_page=100&page=1"):
            return reviews_5
        return {"review_comments": 2, "comments": 1}

    monkeypatch.setattr(fetch_reviews, "get", fake_get)
    from datetime import datetime, timezone
    data = fetch_reviews.collect("o/r", "t", 30, now=datetime(2026, 12, 6, tzinfo=timezone.utc))
    assert [p["number"] for p in data["prs"]] == [5]          # bot PR excluded
    assert data["prs"][0]["approvers"] == ["bruno"]            # author and post-merge approvals excluded


# ----------------------------------------------------------------------------- build_model

@pytest.fixture
def thresholds():
    with open(THRESHOLDS, encoding="utf-8") as fh:
        return json.load(fh)


class TestBuildModel:
    def test_full_fixture_model(self, thresholds):
        m, _ = build_model.build(FIXTURES, thresholds, {}, baseline_path=None)
        assert m["meta"]["verdict"] == "fail"
        assert m["unit_tests"]["status"] == "fail"
        assert m["integration"]["failed"] == 1
        assert m["performance"]["has_data"] and m["performance"]["status"] in ("pass", "warn")
        assert m["sonar"]["quality_gate"] == "Passed"
        assert m["reviews"]["status"] == "fail"
        assert m["contract"]["endpoint_coverage"]["spec_operations"] == 3

    def test_missing_stage_becomes_not_run(self, tmp_path, thresholds):
        out = tmp_path / "output"
        shutil.copytree(FIXTURES, out)
        shutil.rmtree(out / "sonar")
        (out / "mutation" / "status.json").write_text(json.dumps(
            {"stage": "mutation", "status": "skipped", "reason": "pitest-maven is not configured"}))
        m, _ = build_model.build(str(out), thresholds, {}, baseline_path=None)
        assert m["sonar"]["status"] == "not_run"
        assert m["mutation"]["status"] == "not_run"
        assert m["mutation"]["reason"] == "pitest-maven is not configured"
        assert {"area": "Mutation (PIT)", "metric": "Stage not run", "value": "—", "threshold": "—",
                "status": "not_run"} in m["summary"]

    def test_failed_stage_without_outputs_is_a_failure(self, tmp_path, thresholds):
        out = tmp_path / "output"
        (out / "integration").mkdir(parents=True)
        (out / "integration" / "status.json").write_text(json.dumps(
            {"stage": "integration", "status": "failed", "reason": "backend exited during startup"}))
        m, _ = build_model.build(str(out), thresholds, {}, baseline_path=None)
        assert m["integration"]["status"] == "fail" and not m["integration"]["has_data"]
        assert m["integration"]["reason"] == "backend exited during startup"
        assert m["meta"]["verdict"] == "fail"

    def test_empty_output_dir_renders_everything_as_not_run(self, tmp_path, thresholds):
        m, baseline = build_model.build(str(tmp_path), thresholds, {}, baseline_path=None)
        assert all(s["status"] == "not_run" for s in m["stages"])
        assert m["meta"]["verdict"] == "pass" and "not run" in m["meta"]["verdict_reason"]
        assert baseline is None

    def test_regression_against_a_baseline(self, tmp_path, thresholds):
        baseline = tmp_path / "baseline.json"
        baseline.write_text(json.dumps({
            "commit": "abc", "date": "2026-11-01",
            "passing_tests": ["com.qs.groupmatcher.service.EnrollmentServiceTest#updateGradeChangesOnlyTheGrade",
                              "com.qs.groupmatcher.service.GoneTest#deleted"],
            "coverage": {"LINE": 0.95, "BRANCH": 0.70}}))
        m, _ = build_model.build(FIXTURES, thresholds, {}, baseline_path=str(baseline))
        r = m["unit_tests"]["regression"]
        assert r["newly_failing"] == ["com.qs.groupmatcher.service.EnrollmentServiceTest#updateGradeChangesOnlyTheGrade"]
        assert r["removed"] == ["com.qs.groupmatcher.service.GoneTest#deleted"]
        deltas = dict(r["coverage_delta"])
        assert deltas["Line"] == pytest.approx(95 / 105 - 0.95)
        assert deltas["Branch"] == pytest.approx(0.75 - 0.70)

    def test_thresholds_decide_the_status(self, thresholds):
        thresholds["coverage"]["BRANCH"] = 0.5
        thresholds["coverage"]["METHOD"] = 0.5
        thresholds["coverage"]["CLASS"] = 0.5
        m, _ = build_model.build(FIXTURES, thresholds, {}, baseline_path=None)
        assert m["coverage"]["status"] == "pass"

    def test_findings_are_attached(self, thresholds):
        m, _ = build_model.build(FIXTURES, thresholds, {"performance": ["pool too small", ""]}, baseline_path=None)
        assert m["performance"]["findings"] == ["pool too small"]


def test_report_renders_from_the_fixtures(tmp_path, thresholds):
    pytest.importorskip("weasyprint")
    import make_report
    m, _ = build_model.build(FIXTURES, thresholds, {}, baseline_path=None)
    data = tmp_path / "model.json"
    data.write_text(json.dumps(m))
    html = make_report.render(m)
    assert "Software Quality Report" in html
    assert "&lt;" not in m["integration"]["failures"][0]["response"]  # escaping happens in the template, not the model
    make_report.main(["--data", str(data), "--out", str(tmp_path / "r.pdf")])
    assert (tmp_path / "r.pdf").stat().st_size > 10_000
