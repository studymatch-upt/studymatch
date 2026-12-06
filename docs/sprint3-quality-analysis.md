# StudyMatch — Sprint 3 Quality Analysis (§8–§10)

Source of every number: the quality pipeline run of 6 December 2026, 21:49–21:56 UTC, on `release/sprint3` @ `5de99ae`
(`quality/output/quality-report.pdf`). JMeter, the backend and MySQL ran on the same laptop (i7-10610U, 31 GB RAM), so
absolute times are only comparable between runs on that machine.

---

## 8 Performance testing — Apache JMeter

### 8.1 Selected operation

We tested a **mixed workload** instead of a single endpoint, because the real usage of StudyMatch is a mix of reads with a few writes:

| Request | Share | Why it is in the mix |
|---|---|---|
| `GET /api/students` | 40% | the most used screen (student list, search, filters) |
| `GET /api/students/{id}/profile` | 25% | profile calculation: grades + questionnaire + cold-start rule, computed on every call |
| `GET /api/projects?teacherId=` | 15% | the teacher's project list |
| `PUT /api/students/{id}/questionnaire` | 10% | a write that changes the profile |
| `POST /api/students` | 5% | a write with uniqueness checks |
| `GET /api/course-units` | 5% | reference data |

Group generation is not in the mix: a teacher runs it once per project, not hundreds of times per minute. It is listed
as a known limitation below.

### 8.2 Experiments

| | Baseline | Load |
|---|---|---|
| Virtual users | 1 | 50 |
| Ramp-up | 1 s | 30 s |
| Warm-up (discarded) + measured | 30 s + 60 s | 30 s + 180 s |
| Think time between requests | 1000 ms | 1000 ms |
| Database | freshly wiped and seeded | freshly wiped and seeded |

Plan: `quality/jmeter/plan.jmx`. Results: `quality/output/performance/baseline.jtl`, `load.jtl`.

### 8.3 Results

| Metric | Baseline | Load |
|---|---|---|
| Samples (after warm-up) | 57 | 8,821 |
| **Average response time** | 24 ms | 8.5 ms |
| **Median response time** | 26 ms | 7.0 ms |
| **p95 response time** | 46 ms | 22 ms |
| **Throughput** | 0.99 req/s | 49.52 req/s |
| **Error rate** | 0.00% | 0.00% |

Per endpoint under load, the slowest is `PUT /questionnaire` (p95 31 ms, average 15 ms): it writes six answers and the
profile changes with it. Every endpoint stays far below our 500 ms p95 target.

### 8.4 Interpretation

- **No errors at 50 concurrent users.** All 8,821 requests succeeded.
- **Throughput grew 50× with 50× the users** (0.99 → 49.5 req/s). Each user sends about one request per second, so this is
  exactly the load we offered: the server kept up with all of it and was **not saturated**.
- **Response times went down under load** (p95 46 → 22 ms, average 24 → 8.5 ms). This does not mean the API is faster when
  busy. With one request per second, the server is idle between requests: the CPU lowers its frequency, caches go cold and
  each request pays that cost again. Under load the same code paths run continuously and stay warm. The baseline also has
  only 57 samples, so its p95 rests on the 3 slowest requests and is less stable than the load figure.
- **Conclusion:** at 50 concurrent users StudyMatch shows no degradation, and we did not reach its limit. To find the limit,
  the next step is a stress test that keeps adding users until p95 or the error rate breaks the target.

**Limitations:** group generation is not in the load mix; client and server shared one machine.

---

## 9 Software quality metrics

### 9.1 Test coverage — JaCoCo

| Counter | Covered / total | Coverage |
|---|---|---|
| **Line** | 881 / 913 | **96.5%** |
| **Branch** | 235 / 263 | **89.4%** |
| Method | 277 / 289 | 95.8% |

The business logic is well covered: `service.grouping` 91% branches, `service.profile` 90%, `service` 95%.

Important code with weak coverage, and our decision:

| Class | Lines / branches | Decision |
|---|---|---|
| `seed.DemoAcademicDataRunner`, `seed.Sprint3DemoRunner` | 0% / n/a | **Accept.** They only start the demo seeders when the application boots; the seeders themselves are tested. |
| `seed.Sprint3DemoSeeder` | 94% / 78% | **Accept.** Demo data, not product logic. |
| `service.GroupGenerationService` | 91% / 83% | **Add a test.** This is the entry point of group generation; one branch and one method are never executed. |
| `service.grouping.CompetencyMatchingStrategy` | 95% / 92% | **Add tests.** 3 branches missed, and mutation testing (9.5) found surviving mutants at its 25% and 60-point boundaries. |
| `model.QuestionnaireAnswer` | 81% / 50% | Low risk: the missed branches are in equality checks. |

### 9.2 Cyclomatic complexity — SonarQube

Total cyclomatic complexity is **381** over 231 methods, an average of **1.6 per method**. Cognitive complexity is 148.

| File | Cyclomatic | Cognitive |
|---|---|---|
| **`CompetencyMatchingStrategy.java`** | **34** | **24** |
| `Sprint3DemoSeeder.java` | 25 | 24 |
| `GroupExplainer.java` | 21 | 16 |
| `ProfileCalculator.java` | 20 | 12 |

**Most complex: `CompetencyMatchingStrategy`.** It is complex because it runs the whole matching algorithm:
- it rejects duplicate students and validates the weights;
- it computes each student's weighted score;
- it ranks the students and distributes them over the groups in snake order (1→n, n→1);
- for each group, it checks whether an important competency (a weight share of 25% or more) has nobody scoring 60 or more.

Each step is a separate loop or decision, and they add up in one class.

**Decision: acceptable, with one reduction.** The complexity comes from the algorithm itself and is spread over small
private methods; the class has 95% line coverage and its package has a 95% mutation score. One part is not needed,
though: `validWeights()` repeats the validation that `ProjectWeights.validate()` already performs before the strategy is
called (see 9.4). Removing that duplicate reduces complexity without touching the algorithm. That is our §11
maintainability improvement.

### 9.3 Code duplication — SonarQube

**Duplicated lines: 0.0%** (0 blocks).

SonarQube only reports blocks of at least about 10 statements, so it misses short duplicated logic. Reviewing the
weights code by hand found one case of **duplicated business logic**:
- `ProjectWeights.validate()` and `CompetencyMatchingStrategy.validWeights()` both check that every weight is between 0
  and 1 and that at least one is above 0.
- If one copy changes, for example to allow weights above 1, the other one rejects what the first one accepted.

We refactor it in §11.

### 9.4 Maintainability issues — SonarQube

SonarQube reports **0 code smells**, technical debt **0 min** and maintainability rating **A**. The quality gate passed.
Since SonarQube itself has no open issue to select, we used our review of the code for the maintainability finding:

| Finding | Why it matters | Decision | Action |
|---|---|---|---|
| Weight validation is duplicated in `ProjectWeights` and `CompetencyMatchingStrategy` | The two copies can drift apart, and one business rule then has two meanings | **Correct** | Keep a single rule in `ProjectWeights`; the strategy reuses it (§11) |
| `BalancedSequentialGroupFormationStrategy` is no longer used: only its test refers to it | Dead code that still costs tests and build time, and misleads readers about which strategy runs | Correct in the next sprint | Remove the class and its 12 tests together |
| `Project.groupSize` is still stored (default 5), but generation now always forms groups of 4 or 5 | The API returns a value that changes nothing | Keep for now: older clients still send it | Deprecate in the API documentation, then remove it with a migration |

### 9.5 Additional metric — mutation score (PIT)

**Mutation score: 92.3%** (156 of 169 mutants detected). Test strength is 94.5% when mutants on unexecuted code are left out.
Scope: `service.grouping`, `service.profile` and `ProjectWeights`.

**Why this metric:** coverage shows that code was executed, not that its result was checked. PIT makes small changes to
the code (flipping a `<` to `<=`, changing a return value) and checks whether a test fails. A surviving mutant is a bug
our tests would not notice.

**What it found:** 9 mutants survived, and 7 of them are **boundary changes**:
- `ProjectWeights` line 19: a weight of exactly 0 or exactly 1;
- `CompetencyMatchingStrategy` lines 127 and 138: a weight share of exactly 25% and a score of exactly 60;
- `GroupExplainer`.

These are the thresholds of our matching rules, and no test checks the exact boundary value. Tests for them are listed in §11.

---

## 10 Quality summary

| Metric | Result | Interpretation |
|---|---|---|
| **Line coverage** | 96.5% (881/913) | Almost all code runs in tests. The uncovered lines are mostly startup wiring for demo data, which we accept. |
| **Branch coverage** | 89.4% (235/263) | Good. The gaps that matter are in group generation (`GroupGenerationService` 83%, `CompetencyMatchingStrategy` 92%); we add tests there. |
| **Cyclomatic complexity** | 381 total, 1.6 per method; highest file 34 (`CompetencyMatchingStrategy`) | Low on average. The complexity sits in the matching algorithm, where it is expected and well tested; we remove a duplicated validation from it. |
| **Duplicated lines** | 0.0% | No duplicated blocks by SonarQube's definition. A manual review found one duplicated rule below its threshold, which we refactor. |
| **Maintainability issues** | 0 code smells, rating A, 0 min debt | Clean by SonarQube's rules. Our own review found duplicated logic and dead code that SonarQube does not flag. |
| **Mutation score (team metric)** | 92.3% (156/169); test strength 94.5% | The tests detect almost every injected bug in the matching logic. The survivors show that the exact boundaries (0, 1, 25%, 60) are untested. |

### Other evidence used in §11

- **Integration (curl scenarios):** 147/147 calls returned the status the business rules require.
- **Contract tests (Schemathesis):** 67 unique failures over 828 generated requests. They fall into three groups:
  - **One real defect:** `GET /api/course-units` sent with a malformed `Content-Type: multipart/form-data` (no boundary)
    returns **500** instead of 400.
  - **Inconsistent error format (21):** errors raised by Spring itself still use Spring's default JSON body instead of
    the `application/problem+json` format our own handler returns. These are a missing or unreadable body, an id too
    large for a `long`, and an HTTP method the endpoint does not support (405).
  - **Incomplete API description (35 + 9):** the OpenAPI document does not declare the 400/404/409/422 responses, or
    limits such as `curricularYear ≥ 1`, so correct rejections count as "undocumented".
- **Security (ZAP + manual tests S1–S11):** see `docs/sprint3-security.md`.


## 11 Quality improvements

Each improvement follows Problem → Evidence → Modification → Verification.

### 11.1 Security headers on every response

| | |
|---|---|
| **Problem** | API responses did not send `X-Content-Type-Options`, `Cache-Control` or `X-Frame-Options`. |
| **Evidence** | OWASP ZAP alert *X-Content-Type-Options Header Missing* (Low) on every endpoint; Postman security test S11 failed (21/24). |
| **Modification** | New `SecurityHeadersFilter` (`config` package) adds `X-Content-Type-Options: nosniff`, `Cache-Control: no-store` and `X-Frame-Options: DENY` to every response, including errors. |
| **Verification** | `SecurityHeadersIntegrationTest` (2 tests); Postman 24/24; ZAP re-scan without the alert (0 high, 1 medium, 0 low). Details and screenshots: [sprint3-security.md](sprint3-security.md). |

### 11.2 Identified for the next sprint

- **Duplicated weight validation** (9.3, 9.4): `CompetencyMatchingStrategy` keeps its own copy of the rule in `ProjectWeights`. Planned: the strategy reuses `ProjectWeights.validate`.
- **Boundary tests** suggested by the surviving mutants (9.5): exact values 0, 1, 25% and 60.
- **Contract tests**: return `application/problem+json` for errors raised by Spring itself, fix the 500 on a malformed `multipart/form-data` request, and declare the 400/404/409/422 responses in the OpenAPI document.