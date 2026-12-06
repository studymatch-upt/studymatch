#!/usr/bin/env python3
"""Regenerates tests/fixtures/output/: a complete, made-up quality/output/ folder in the
real file formats of every tool (Surefire XML, JaCoCo XML, JSONL, JMeter CSV, Sonar API
JSON, PIT XML, GitHub JSON). The Schemathesis files in fixtures/contract/ are real output
of Schemathesis 4.35 against a small fake API and are copied as they are.

    python3 quality/tests/fixtures/make_fixtures.py

Used by the tests and to render a demo report without running any tool.
"""
import json
import os
import random
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "output")
rnd = random.Random(20261206)


def write(path, text):
    path = os.path.join(OUT, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


def status(stage, state="ok", code=0, reason=""):
    write(f"{stage}/status.json", json.dumps({
        "stage": stage, "status": state, "exit_code": code, "reason": reason,
        "started_at": "2026-12-06T09:40:00Z", "finished_at": "2026-12-06T09:52:00Z"}, indent=2))


def surefire(classname, cases):
    """cases: list of (name, time, outcome[, message])"""
    rows = []
    for case in cases:
        name, time, outcome = case[:3]
        inner = ""
        if outcome in ("failure", "error"):
            msg = case[3]
            inner = (f'<{outcome} message="{msg}" type="org.opentest4j.AssertionFailedError">'
                     f'org.opentest4j.AssertionFailedError: {msg}\n\tat {classname}.{name}({classname.rsplit(".", 1)[-1]}.java:42)'
                     f'</{outcome}>')
        elif outcome == "skipped":
            inner = '<skipped message="disabled"/>'
        rows.append(f'  <testcase name="{name}" classname="{classname}" time="{time}">{inner}</testcase>')
    failures = sum(c[2] == "failure" for c in cases)
    errors = sum(c[2] == "error" for c in cases)
    skipped = sum(c[2] == "skipped" for c in cases)
    total = sum(c[1] for c in cases)
    return (f'<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<testsuite xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" name="{classname}" time="{total:.3f}" '
            f'tests="{len(cases)}" errors="{errors}" skipped="{skipped}" failures="{failures}">\n'
            f'  <properties><property name="java.version" value="21.0.5"/></properties>\n'
            + "\n".join(rows) + "\n</testsuite>\n")


def make_unit():
    status("unit")
    p = "com.qs.groupmatcher"
    write(f"unit/surefire/TEST-{p}.service.profile.ProfileCalculatorTest.xml",
          surefire(f"{p}.service.profile.ProfileCalculatorTest",
                   [(f"case{i}", 0.004, "passed") for i in range(1, 9)]))
    write(f"unit/surefire/TEST-{p}.service.EnrollmentServiceTest.xml",
          surefire(f"{p}.service.EnrollmentServiceTest", [
              ("addStoresTheResultAndFormatsTheAcademicYear", 0.21, "passed"),
              ("addRejectsTheSameAttemptTwice", 0.02, "passed"),
              ("updateGradeChangesOnlyTheGrade", 0.01, "failure", "expected: 16.5 but was: 16.0"),
              ("deleteRemovesTheEnrollment", 0.01, "passed"),
          ]))
    write(f"unit/surefire/TEST-{p}.model.EnrollmentTest.xml",
          surefire(f"{p}.model.EnrollmentTest", [
              ("acceptsBoundaryGradesAndKeepsTwoDecimals", 0.003, "passed"),
              ("rejectsGradesOutsideZeroToTwenty", 0.002, "passed"),
              ("notYetImplemented", 0.0, "skipped"),
          ]))
    write(f"unit/failsafe/TEST-{p}.controller.AcademicHistoryApiIT.xml",
          surefire(f"{p}.controller.AcademicHistoryApiIT", [
              ("addsAnEnrollmentAndListsIt", 1.9, "passed"),
              ("rejectsInvalidAnswers", 0.12, "passed"),
              ("profileCombinesQuestionnaireAndLatestAttemptOnly", 0.3, "passed"),
          ]))

    def counters(**kw):
        return "".join(f'<counter type="{t}" missed="{m}" covered="{c}"/>' for t, (m, c) in kw.items())

    classes = {
        "model": [("CourseUnit", dict(INSTRUCTION=(4, 96), BRANCH=(1, 3), LINE=(1, 24), COMPLEXITY=(1, 10), METHOD=(0, 8), CLASS=(0, 1))),
                  ("Enrollment", dict(INSTRUCTION=(10, 110), BRANCH=(3, 5), LINE=(3, 30), COMPLEXITY=(3, 12), METHOD=(2, 10), CLASS=(0, 1)))],
        "service": [("EnrollmentService", dict(INSTRUCTION=(0, 180), BRANCH=(1, 7), LINE=(0, 40), COMPLEXITY=(1, 12), METHOD=(0, 8), CLASS=(0, 1)))],
        "seed": [("DemoAcademicDataRunner", dict(INSTRUCTION=(8, 0), BRANCH=(0, 0), LINE=(4, 0), COMPLEXITY=(2, 0), METHOD=(2, 0), CLASS=(1, 0)))],
        "": [("GroupMatcherApplication", dict(INSTRUCTION=(5, 3), BRANCH=(0, 0), LINE=(2, 1), COMPLEXITY=(1, 1), METHOD=(1, 1), CLASS=(0, 1)))],
    }
    order = ["INSTRUCTION", "BRANCH", "LINE", "COMPLEXITY", "METHOD", "CLASS"]
    totals = {t: [0, 0] for t in order}
    packages_xml = []
    for pkg, items in classes.items():
        name = "com/qs/groupmatcher" + (f"/{pkg}" if pkg else "")
        pkg_tot = {t: [0, 0] for t in order}
        cls_xml = []
        for cname, cnt in items:
            for t in order:
                m, c = cnt[t]
                pkg_tot[t][0] += m; pkg_tot[t][1] += c
                totals[t][0] += m; totals[t][1] += c
            cls_xml.append(f'<class name="{name}/{cname}" sourcefilename="{cname}.java">'
                           f'<method name="&lt;init&gt;" desc="()V" line="10">{counters(INSTRUCTION=(0, 3))}</method>'
                           f'{counters(**{t: cnt[t] for t in order if cnt[t] != (0, 0)})}</class>')
        packages_xml.append(f'<package name="{name}">{"".join(cls_xml)}'
                            f'<sourcefile name="X.java"><line nr="1" mi="0" ci="1" mb="0" cb="0"/>{counters(LINE=(0, 1))}</sourcefile>'
                            f'{counters(**{t: tuple(pkg_tot[t]) for t in order if pkg_tot[t] != [0, 0]})}</package>')
    write("unit/jacoco.xml",
          '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          '<!DOCTYPE report PUBLIC "-//JACOCO//DTD Report 1.1//EN" "report.dtd">'
          '<report name="group-matcher"><sessioninfo id="vm-1" start="1" dump="2"/>'
          + "".join(packages_xml) + counters(**{t: tuple(totals[t]) for t in order}) + "</report>")


def make_integration():
    status("integration", "failed", 1, "1 of 12 calls returned an unexpected status")
    rows = [
        ("Users", "list teachers", "GET", "/api/users?role=TEACHER", None, 200, 200),
        ("Users", "unknown role value", "GET", "/api/users?role=ADMIN", None, 400, 400),
        ("Students (2.1)", "create student", "POST", "/api/students",
         '{"name":"Script Student","email":"script.student@school.test","studentNumber":"A90001","curricularYear":2}', 201, 201),
        ("Students (2.1)", "list students: curricularYear 0", "GET", "/api/students?curricularYear=0", None, 422, 400),
        ("Students (2.1)", "get student", "GET", "/api/students/15", None, 200, 200),
        ("Course units (2.2)", "list seeded course units (6)", "GET", "/api/course-units", None, 200, 200),
        ("Course units (2.2)", "get course unit", "GET", "/api/course-units/7", None, 200, 200),
        ("Enrollments (2.2)", "add enrollment: AED attempt 1", "POST", "/api/students/15/enrollments",
         '{"courseUnitCode":"AED","academicYear":2024,"attempt":1,"grade":8}', 201, 201),
        ("Enrollments (2.2)", "list enrollments", "GET", "/api/students/15/enrollments", None, 200, 200),
        ("Questionnaire (2.2)", "put questionnaire", "PUT", "/api/students/15/questionnaire",
         '{"answers":{"PROGRAMMING":3}}', 200, 200),
        ("Profile", "profile: Carla", "GET", "/api/students/3/profile", None, 200, 200),
        ("Profile", "delete enrollment", "DELETE", "/api/students/15/enrollments/22", None, 204, 204),
    ]
    lines = []
    for i, (group, name, method, path, body, exp, act) in enumerate(rows, 1):
        response = ('{"title":"Bad Request","status":400,"detail":"Failed to convert \'curricularYear\'",'
                    '"instance":"/api/students"}') if exp != act else '{"ok":true}'
        lines.append(json.dumps({
            "id": i, "group": group, "name": name, "method": method, "path": path, "request_body": body,
            "expected_status": exp, "actual_status": act, "verdict": "PASS" if exp == act else "FAIL",
            "duration_ms": round(rnd.uniform(4, 40), 1), "location": None, "response_body": response,
            "timestamp": "2026-12-06T09:45:00+00:00"}, ensure_ascii=False))
    write("integration/results.jsonl", "\n".join(lines) + "\n")


def make_contract():
    status("contract", "failed", 1, "schemathesis found failures")
    os.makedirs(os.path.join(OUT, "contract"), exist_ok=True)
    for name in ("junit.xml", "report.json", "openapi.json"):
        shutil.copy(os.path.join(HERE, "contract", name), os.path.join(OUT, "contract", name))


JTL_HEADER = ("timeStamp,elapsed,label,responseCode,responseMessage,threadName,dataType,success,"
              "failureMessage,bytes,sentBytes,grpThreads,allThreads,URL,Latency,IdleTime,Connect")
LABELS = [("GET /api/students", 40, 18), ("GET /api/students/{id}/profile", 25, 26),
          ("GET /api/projects?teacherId", 15, 16), ("PUT /api/students/{id}/questionnaire", 10, 30),
          ("POST /api/students", 5, 34), ("GET /api/course-units", 5, 9)]


def jtl(users, seconds, warmup, slowdown, error_rate):
    t0 = 1796203200000
    rows = [JTL_HEADER]
    for thread in range(users):
        t = t0 + thread * 300
        while t < t0 + (warmup + seconds) * 1000:
            label, _, base = rnd.choices(LABELS, weights=[w for _, w, _ in LABELS])[0]
            warm = 3.0 if t - t0 < 10_000 else 1.0
            elapsed = int(base * slowdown * warm * rnd.lognormvariate(0, 0.45)) + 1
            ok = rnd.random() > error_rate
            code, msg = ("200", "") if ok else ("500", "Internal Server Error")
            if ok and label.startswith("POST"):
                code = "201"
            rows.append(f"{t},{elapsed},{label},{code},{msg or 'OK'},Users 1-{thread + 1},text,"
                        f"{str(ok).lower()},,{rnd.randint(300, 2400)},{rnd.randint(150, 400)},{users},{users},"
                        f"http://localhost:8080/x,{max(elapsed - 1, 0)},0,{1 if t == t0 else 0}")
            t += elapsed + 1000
    return "\n".join(rows) + "\n"


def make_performance():
    status("performance")
    write("performance/config.json", json.dumps({
        "quick": False, "think_ms": 1000, "warmup_s": 30,
        "mix": "40% GET /students · 25% GET /profile · 15% GET /projects · 10% PUT /questionnaire · 5% POST /students · 5% GET /course-units",
        "runs": {"baseline": {"users": 1, "rampup_s": 1, "measured_s": 60},
                 "load": {"users": 20, "rampup_s": 30, "measured_s": 90}}}, indent=2))
    write("performance/baseline.jtl", jtl(1, 60, 30, 1.0, 0.0))
    write("performance/load.jtl", jtl(20, 90, 30, 4.2, 0.004))


def make_sonar():
    status("sonar")
    measures = {"ncloc": "1842", "functions": "204", "classes": "50", "complexity": "268",
                "cognitive_complexity": "141", "duplicated_lines_density": "1.8", "duplicated_lines": "33",
                "duplicated_blocks": "3", "sqale_index": "200", "sqale_debt_ratio": "0.6", "sqale_rating": "1.0",
                "reliability_rating": "1.0", "security_rating": "1.0", "bugs": "0", "vulnerabilities": "0",
                "code_smells": "17", "coverage": "96.4"}
    write("sonar/measures.json", json.dumps({"component": {
        "key": "studymatch-backend", "name": "group-matcher", "qualifier": "TRK",
        "measures": [{"metric": k, "value": v, "bestValue": False} for k, v in measures.items()]
        + [{"metric": "new_coverage", "period": {"index": 1, "value": "88.0"}}]}}, indent=2))
    write("sonar/qualitygate.json", json.dumps({"projectStatus": {"status": "OK", "conditions": [
        {"status": "OK", "metricKey": "new_coverage", "comparator": "LT", "errorThreshold": "80", "actualValue": "88.0"},
        {"status": "OK", "metricKey": "new_duplicated_lines_density", "comparator": "GT", "errorThreshold": "3", "actualValue": "0.0"}]}}, indent=2))
    write("sonar/issues.json", json.dumps({"total": 17, "issues": [
        {"key": "a1", "rule": "java:S3776", "severity": "CRITICAL", "component": "studymatch-backend:src/main/java/com/qs/groupmatcher/service/profile/ProfileCalculator.java",
         "line": 58, "message": "Refactor this method to reduce its Cognitive Complexity from 17 to the 15 allowed."},
        {"key": "a2", "rule": "java:S1192", "severity": "MAJOR", "component": "studymatch-backend:src/main/java/com/qs/groupmatcher/service/StudentService.java",
         "line": 41, "message": "Define a constant instead of duplicating this literal \"Student\" 4 times."},
        {"key": "a3", "rule": "java:S1128", "component": "studymatch-backend:src/test/java/com/qs/groupmatcher/service/EnrollmentServiceTest.java",
         "message": "Remove this unused import 'java.util.Map'.", "impacts": [{"softwareQuality": "MAINTAINABILITY", "severity": "LOW"}]}]}, indent=2))
    write("sonar/files.json", json.dumps({"paging": {"pageIndex": 1, "pageSize": 10, "total": 3}, "components": [
        {"key": "k1", "name": "ProfileCalculator.java", "path": "src/main/java/com/qs/groupmatcher/service/profile/ProfileCalculator.java",
         "measures": [{"metric": "complexity", "value": "22"}, {"metric": "cognitive_complexity", "value": "17"}]},
        {"key": "k2", "name": "StudentService.java", "path": "src/main/java/com/qs/groupmatcher/service/StudentService.java",
         "measures": [{"metric": "complexity", "value": "18"}, {"metric": "cognitive_complexity", "value": "12"}]},
        {"key": "k3", "name": "ProjectService.java", "path": "src/main/java/com/qs/groupmatcher/service/ProjectService.java",
         "measures": [{"metric": "complexity", "value": "16"}, {"metric": "cognitive_complexity", "value": "11"}]}]}, indent=2))


def make_mutation():
    status("mutation")
    muts = []
    spec = [("com.qs.groupmatcher.service.profile.ProfileCalculator", "KILLED", 12),
            ("com.qs.groupmatcher.service.profile.ProfileCalculator", "SURVIVED", 2),
            ("com.qs.groupmatcher.model.QuestionnaireAnswer", "KILLED", 3),
            ("com.qs.groupmatcher.model.QuestionnaireAnswer", "SURVIVED", 1),
            ("com.qs.groupmatcher.service.EnrollmentService", "KILLED", 6),
            ("com.qs.groupmatcher.service.EnrollmentService", "TIMED_OUT", 1),
            ("com.qs.groupmatcher.seed.DemoAcademicDataSeeder", "NO_COVERAGE", 2)]
    line = 40
    for cls, state, n in spec:
        for _ in range(n):
            line += 3
            detected = "true" if state in ("KILLED", "TIMED_OUT") else "false"
            muts.append(
                f"<mutation detected='{detected}' status='{state}' numberOfTestsRun='3'>"
                f"<sourceFile>{cls.rsplit('.', 1)[-1]}.java</sourceFile><mutatedClass>{cls}</mutatedClass>"
                f"<mutatedMethod>validAnswer</mutatedMethod><methodDescription>(I)I</methodDescription>"
                f"<lineNumber>{line}</lineNumber>"
                f"<mutator>org.pitest.mutationtest.engine.gregor.mutators.ConditionalsBoundaryMutator</mutator>"
                f"<indexes><index>5</index></indexes><blocks><block>1</block></blocks>"
                f"<killingTest>{'' if detected == 'false' else 'com.qs.Test.[method:x()]'}</killingTest>"
                f"<description>changed conditional boundary</description></mutation>")
    write("mutation/mutations.xml", "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<mutations partial=\"false\">\n"
          + "\n".join(muts) + "\n</mutations>\n")


def make_reviews():
    status("reviews")
    write("reviews/reviews.json", json.dumps({
        "repo": "studymatch-upt/studymatch", "since": "2026-11-06T09:00:00+00:00", "until": "2026-12-06T09:00:00+00:00",
        "prs": [
            {"number": 10, "title": "Student CRUD (2.1)", "author": "mca", "created_at": "2026-11-10T09:00:00Z",
             "merged_at": "2026-11-11T03:00:00Z", "approvals": 2, "approvers": ["a", "b"], "review_comments": 4, "comments": 1},
            {"number": 12, "title": "Academic history (2.2)", "author": "mca", "created_at": "2026-11-12T09:00:00Z",
             "merged_at": "2026-11-13T11:30:00Z", "approvals": 1, "approvers": ["a"], "review_comments": 6, "comments": 1},
            {"number": 14, "title": "Hotfix README", "author": "b", "created_at": "2026-11-20T10:00:00Z",
             "merged_at": "2026-11-20T11:00:00Z", "approvals": 0, "approvers": [], "review_comments": 0, "comments": 0},
        ]}, indent=2))


def make_env():
    write("env.json", json.dumps({
        "generated_at": "2026-12-06 09:52 WET", "commit": "fixture", "branch": "main", "dirty": False,
        "machine": [["OS", "Linux Mint 22.1"], ["CPU", "Intel(R) Core(TM) i5-10310U, 8 logical CPUs"], ["RAM", "15.4 GB"],
                    ["Java", 'openjdk version "21.0.5"'], ["Database", "mysql  Ver 8.4.3"]],
        "tools": [["Python", "3.12.3"], ["Apache JMeter", "5.6.3"], ["Schemathesis", "schemathesis, version 4.35.0"],
                  ["WeasyPrint", "68.0"]]}, indent=2))


if __name__ == "__main__":
    shutil.rmtree(OUT, ignore_errors=True)
    make_env(); make_unit(); make_integration(); make_contract()
    make_performance(); make_sonar(); make_mutation(); make_reviews()
    print(f"fixtures written to {OUT}")
