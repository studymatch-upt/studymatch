# Quality pipeline — implementation tutorial

What you get: one command, `quality/run-quality.sh`, that runs every quality stage and
produces `quality/output/quality-report.pdf`.

```
run-quality.sh
 ├─ stages/10-unit.sh          ./mvnw clean verify      → surefire/failsafe XML, jacoco.xml
 ├─ stages/20-integration.sh   147 curl scenarios       → results.jsonl
 ├─ stages/30-contract.sh      Schemathesis             → junit.xml, report.json, openapi.json
 ├─ stages/40-performance.sh   JMeter baseline + load   → baseline.jtl, load.jtl, config.json
 ├─ stages/50-sonar.sh         SonarQube + Web API      → measures/qualitygate/issues/files.json
 ├─ stages/60-mutation.sh      PIT                      → mutations.xml
 ├─ stages/70-reviews.sh       GitHub REST API          → reviews.json
 └─ report/build_model.py  →  model.json  →  report/make_report.py  →  quality-report.pdf
```

A stage whose tool isn't set up yet doesn't break anything. It is recorded as **NOT RUN**
with the reason, and the reason names the plan task that enables it. Today unit and
integration work as soon as you copy the files in. Each other stage turns on when you
finish its task in section 4.

---

## 1. Put it in the repo (15 min)

From the repo root (`~/Projects/QS/studymatch`), on a new branch:

```bash
git switch main && git pull
git switch -c feature/quality-pipeline

# unzip the delivery somewhere, then copy its two folders in
cp -r ~/Downloads/quality-pipeline/quality .
cp -r ~/Downloads/quality-pipeline/docs/quality docs/

cat quality/gitignore-additions.txt >> .gitignore && rm quality/gitignore-additions.txt
chmod +x quality/run-quality.sh quality/stages/*.sh backend/mvnw
```

If you already have `scripts/api-smoke-test.sh`, delete it. `quality/stages/20-integration.sh` replaces it:
same calls, but it writes JSON, looks ids up by email and lives with the other stages.

Create the Python environment once. It holds WeasyPrint, Schemathesis and pytest:

```bash
sudo apt install libpango-1.0-0 libpangoft2-1.0-0 fonts-dejavu   # usually already there on Mint
python3 -m venv quality/.venv
quality/.venv/bin/pip install -r quality/requirements.txt
```

Python version: Mint 21 is based on Ubuntu 22.04, which ships Python 3.10. Schemathesis 4.31
and later need Python 3.11, so on 3.10 pip installs 4.30.1. The pipeline supports both and is
tested with both.

Check that the report half works before touching any real tool:

```bash
quality/.venv/bin/python -m pytest quality/tests -q          # expect: 39 passed
quality/.venv/bin/python quality/report/build_model.py \
    --output-dir quality/tests/fixtures/output --out /tmp/model.json --baseline none
quality/.venv/bin/python quality/report/make_report.py --data /tmp/model.json --out /tmp/demo.pdf
xdg-open /tmp/demo.pdf
```

`demo.pdf` is built from made-up fixtures, so every section has content and every status
appears somewhere. Use it to see what each section will look like.

Commit at this point. Use `git add quality docs .gitignore`, not `git add .`, and check that
`git status` shows nothing from `quality/output/` or `quality/.venv/`.

## 2. First real run (10 min)

```bash
docker compose up -d          # MySQL
# stop your own backend: the pipeline starts its own on :8080
quality/run-quality.sh
```

What happens, in order:

1. `tools/collect_env.py` records the commit, branch, OS, CPU, RAM, Java, MySQL and tool
   versions in `output/env.json`.
2. **unit** runs `./mvnw clean verify` with failing tests ignored, so you still get coverage.
   It copies the XML reports and `jacoco.xml`. The jar it builds is reused by the next stages.
3. **integration**, **contract** and **performance** each wipe the `group_matcher`
   database, start the jar, wait for `/actuator/health`, do their work and stop it. Every
   stage gets a clean, freshly seeded database.
4. **sonar**, **mutation** and **reviews** are skipped with a reason until you set them up.
5. `build_model.py` and `make_report.py` produce the PDF. A copy of the PDF and the model goes
   to `output/history/<timestamp>/`.

Expected on the first run: unit and integration have content; the rest are NOT RUN.
**The database is wiped**, so don't run the pipeline against data you want to keep.

If the integration stage shows failed calls, read them in section 4 of the PDF before
assuming the script is wrong. Some expected statuses are guesses from when the script was
written; for example, `curricularYear=0` expects 422. Every failure is either a bug in the
API or a wrong expectation in the script. Decide which, then fix that one.

## 3. How it works — read the code in this order

Read it in this order before changing anything. Each file is short.

| # | File | What to understand |
|---|---|---|
| 1 | `quality/run-quality.sh` | Argument parsing, the stage loop, `--only` vs `--skip`, and why a failed stage never stops the loop (`|| true`). |
| 2 | `quality/lib/common.sh` | The **status protocol**: every stage writes `output/<stage>/status.json` with `ok`, `failed` or `skipped`. Also `backend_start_fresh` (DB reset, start the jar, health wait) and `backend_stop` (kills the whole process group, via `setsid`). |
| 3 | `quality/stages/20-integration.sh` | The `call` function, `id_by_email`, and why JSON is written by `tools/jsonl_append.py` instead of `printf`: escaping in bash is a trap. |
| 4 | `quality/stages/40-performance.sh` + `jmeter/plan.jmx` | Properties (`-Jthreads=...`) make one plan serve both runs. The warm-up is recorded but excluded later. |
| 5 | `quality/report/parsers/*.py` | One file per tool format. Paths in, plain dicts out, **no thresholds**. Start with `jacoco.py` and `jmeter.py`. |
| 6 | `quality/report/build_model.py` | Applies `thresholds.json`, decides each section's status (`pass/warn/fail/not_run`) and the verdict, and runs the baseline diff. |
| 7 | `quality/report/template.html` | Each section starts with `section_head(...)`; `has_data: false` prints the reason instead of the content. |
| 8 | `quality/tests/test_parsers.py` | What is tested and with which fixtures. |

Design decisions worth being able to defend:

- **Stages write tool files, never the PDF.** The PDF only reads machine-readable output. You
  can rerun one stage, rebuild the PDF, or test the parsers without running any tool.
- **Parsers know nothing about thresholds.** `build_model.py` is the only place that judges.
  Changing a limit is a one-line edit in `thresholds.json`.
- **Skipped ≠ failed.** A missing tool is NOT RUN (grey). A tool that ran and failed is
  FAIL (red), even when it produced no output.
- **Every percentile is nearest-rank.** It always returns a value that was actually
  measured. The formula is printed in the PDF next to the numbers.
- **The verdict is the worst row in the summary.** NOT RUN never turns the verdict green or
  red; the cover says how many stages didn't run.

## 4. Turning each stage on

| Stage | Works today? | What it needs | Plan task |
|---|---|---|---|
| unit | yes | `backend/mvnw` executable | P1-03/P1-04 improve it |
| integration | yes | Docker MySQL up, port 8080 free | — |
| contract | no | springdoc in the backend | P9-01 |
| performance | no | JMeter installed | P4-01 |
| sonar | no | SonarQube running + token | P5-01…P5-03 |
| mutation | no | pitest-maven in `pom.xml` | P6-01 |
| reviews | no | GitHub token | P8-02 |

Test one stage at a time with `quality/run-quality.sh --only <stage>`. The other sections
keep their last output, and each section shows when its stage ran.

### 4.1 unit — two improvements

**Coverage gate.** Add a `check` execution to the existing `jacoco-maven-plugin` in
`backend/pom.xml`, with the same numbers as `quality/thresholds.json`:

```xml
<configuration>
    <excludes>
        <exclude>**/GroupMatcherApplication.class</exclude>
    </excludes>
</configuration>
<!-- ... inside <executions>, next to prepare-agent and report: -->
<execution>
    <id>check</id>
    <phase>verify</phase>
    <goals><goal>check</goal></goals>
    <configuration>
        <rules>
            <rule>
                <element>BUNDLE</element>
                <limits>
                    <limit><counter>LINE</counter><value>COVEREDRATIO</value><minimum>0.90</minimum></limit>
                    <limit><counter>BRANCH</counter><value>COVEREDRATIO</value><minimum>0.80</minimum></limit>
                    <limit><counter>METHOD</counter><value>COVEREDRATIO</value><minimum>0.95</minimum></limit>
                    <limit><counter>CLASS</counter><value>COVEREDRATIO</value><minimum>0.95</minimum></limit>
                </limits>
            </rule>
        </rules>
    </configuration>
</execution>
```

The `report` execution must be bound to `verify` and must come **before** `check` in the
file, so the report is written even when the gate fails.

**Unit vs integration split (P1-04).** Until you rename the `@SpringBootTest` classes to
`*IT` and add `maven-failsafe-plugin`, all tests appear as "Unit (Surefire)". After the
split, the stage picks up `failsafe-reports/` automatically. No script change is needed.

### 4.2 integration — adding a scenario

Add one line in the right `section` of `quality/stages/20-integration.sh`:

```bash
call "create student: name of 121 characters" 400 POST /api/students \
    '{"name":"'"$(printf 'a%.0s' {1..121})"'","email":"long@school.test","studentNumber":"A90100","curricularYear":2}'
```

Use the variables (`$CARLA`, `$TEACHER_ANA`, `$S1`...) instead of numbers: ids are looked
up by email, so the script still works after you add seed data.

### 4.3 contract — Schemathesis (P9-01)

Add springdoc to `backend/pom.xml`. Spring Boot 4 needs the **3.x** line; take the newest
3.x from Maven Central:

```xml
<dependency>
    <groupId>org.springdoc</groupId>
    <artifactId>springdoc-openapi-starter-webmvc-api</artifactId>
    <version>3.x.y</version>
</dependency>
```

Then run `./mvnw clean verify` and `quality/run-quality.sh --only unit --only contract`.

Expect many failures on the first run. That's the point of P9-02 and P9-04: fix the spec
with `@ApiResponse` annotations, fix real bugs, and add a regression test for each one. The
custom check in `quality/schemathesis/hooks.py` requires every 4xx to be
`application/problem+json` with `status` and `title`. It will flag every error that bypasses
`GlobalExceptionHandler`, which is task P0-03. Settings: `SCHEMATHESIS_MAX_EXAMPLES`
(default 50), `SCHEMATHESIS_SEED` (default 20261202), `SCHEMATHESIS_PHASES`.

### 4.4 performance — JMeter (P4-01)

```bash
cd ~/tools
# download apache-jmeter-5.6.3.tgz and its .sha512 from https://jmeter.apache.org/download_jmeter.cgi
sha512sum -c apache-jmeter-5.6.3.tgz.sha512
tar xzf apache-jmeter-5.6.3.tgz
echo 'export JMETER_HOME=$HOME/tools/apache-jmeter-5.6.3' >> ~/.bashrc && source ~/.bashrc
```

1. **Open the plan in the GUI first** and read it: `$JMETER_HOME/bin/jmeter -t quality/jmeter/plan.jmx`.
   It has one thread group, a constant 1 s think time, a Switch Controller that picks one
   request per iteration by weight, and six HTTP samplers. The sampler names are the endpoint
   labels in the PDF. Don't save from the GUI unless you mean to change the plan.
2. Short trial run: `PERF_QUICK=1 PERF_HTML=1 quality/run-quality.sh --only performance`
   (about 2 minutes). Compare the PDF with JMeter's own dashboard in
   `quality/output/performance/html-load/index.html`. Averages and p95 should agree within a
   few percent (P4-05 review checklist).
3. Full run: `quality/run-quality.sh --only performance`. That's 90 s baseline plus 210 s
   load, plus two backend starts.

Knobs: `LOAD_USERS`, `LOAD_SECONDS`, `BASELINE_SECONDS`, `WARMUP_SECONDS`, `LOAD_RAMPUP`,
`THINK_MS`.

The write traffic uses `PUT /questionnaire` and `POST /students` (unique email and number),
not `POST /enrollments`, because random enrollments would collide on
(student, unit, attempt) and count 409s as errors. Two users can still replace the same
student's questionnaire at the same moment. If that produces 409s or 500s under load, it is
a real concurrency finding: report it, don't hide it.

### 4.5 sonar — SonarQube (P5-01…P5-03)

Host settings, once (Elasticsearch inside SonarQube refuses to start without them):

```bash
echo -e "vm.max_map_count=524288\nfs.file-max=131072" | sudo tee /etc/sysctl.d/99-sonarqube.conf
sudo sysctl --system
```

Add the services to `docker-compose.yml` under a profile, so `docker compose up -d` still
starts only MySQL:

```yaml
  sonarqube:
    image: sonarqube:community
    profiles: ["quality"]
    depends_on: [sonar-db]
    environment:
      SONAR_JDBC_URL: jdbc:postgresql://sonar-db:5432/sonar
      SONAR_JDBC_USERNAME: sonar
      SONAR_JDBC_PASSWORD: sonar
    ports: ["9000:9000"]
    volumes:
      - sonar-data:/opt/sonarqube/data
      - sonar-extensions:/opt/sonarqube/extensions
      - sonar-logs:/opt/sonarqube/logs
  sonar-db:
    image: postgres:16        # check the supported versions in the SonarQube docs
    profiles: ["quality"]
    environment:
      POSTGRES_USER: sonar
      POSTGRES_PASSWORD: sonar
      POSTGRES_DB: sonar
    volumes:
      - sonar-db:/var/lib/postgresql/data
# and under the existing top-level `volumes:` add: sonar-data, sonar-extensions, sonar-logs, sonar-db
```

```bash
docker compose --profile quality up -d     # first start takes ~2 min
# http://localhost:9000 → admin/admin → change password → My Account → Security → generate token
echo 'export SONAR_TOKEN=squ_...' >> ~/.bashrc && source ~/.bashrc   # never in git
quality/run-quality.sh --only unit --only sonar
```

The stage calls the scanner with full Maven coordinates, so `pom.xml` doesn't need the
plugin. It passes `sonar.qualitygate.wait=true`, so a failing gate shows up as a failed stage.

### 4.6 mutation — PIT (P6-01, a spike)

Add to `<build><plugins>` in `backend/pom.xml`:

```xml
<plugin>
    <groupId>org.pitest</groupId>
    <artifactId>pitest-maven</artifactId>
    <version>1.30.2</version>
    <dependencies>
        <dependency>
            <groupId>org.pitest</groupId>
            <artifactId>pitest-junit5-plugin</artifactId>
            <version>1.2.3</version>
        </dependency>
    </dependencies>
    <configuration>
        <targetClasses>
            <param>com.qs.groupmatcher.service.*</param>
            <param>com.qs.groupmatcher.model.*</param>
        </targetClasses>
        <targetTests>
            <param>com.qs.groupmatcher.*Test</param>
        </targetTests>
        <excludedTestClasses>
            <param>com.qs.groupmatcher.*IT</param>
            <param>com.qs.groupmatcher.*IntegrationTest</param>
        </excludedTestClasses>
    </configuration>
</plugin>
```

`quality/run-quality.sh --only mutation`. If PIT reports "no tests found" or a JUnit
platform error, that's the Boot 4 / JUnit compatibility risk from the plan: read the
printed JUnit versions and stop after ~3 hours (fallback metric in P6-01). The threshold
lives in `thresholds.json` (`mutation.score`), not in the POM.

### 4.7 reviews — GitHub (P8-02)

GitHub → Settings → Developer settings → Fine-grained tokens. Resource owner
`studymatch-upt`, repository `studymatch` only, permission **Pull requests: Read-only**.

```bash
echo 'export GITHUB_TOKEN=github_pat_...' >> ~/.bashrc && source ~/.bashrc
quality/run-quality.sh --only reviews        # REVIEW_DAYS=60 for a longer period
```

## 5. Everyday use

| Command | When |
|---|---|
| `quality/run-quality.sh` | Before a demo or a PR you want measured. Everything. |
| `quality/run-quality.sh --skip performance --skip mutation` | Quick full report (skips the two slow stages). |
| `quality/run-quality.sh --only integration` | After changing the API or the scenarios. |
| `quality/run-quality.sh --report-only` | After editing `thresholds.json`, `findings.json` or the template. |
| `quality/run-quality.sh --update-baseline` | After a green run you want future runs compared with; then commit `quality/baseline.json`. Refused if any test fails. |
| `quality/run-quality.sh --no-reset` | Against a backend you started yourself (CI). Never wipes the DB. |
| `quality/.venv/bin/python -m pytest quality/tests -q` | After changing anything in `quality/report/`. |

The exit code is non-zero when the verdict is FAIL, so the same command can gate CI later (P7).

**Writing findings.** The PDF shows numbers; you explain them. After reading a run, add one
or two sentences per point to `quality/findings.json`, for example
`"performance": ["The profile endpoint is the slowest under load: ..."]`. Then run
`--report-only`. Commit `findings.json` together with the run it describes.

## 6. Extending the report (adding a metric)

Always the same four steps, in this order:

1. **Parser**: read the new value in `report/parsers/<tool>.py` (no judgment there).
2. **Model**: put it in the section in `build_model.py`; if it has a limit, add the limit to
   `thresholds.json` and a row in `summary_rows()`.
3. **Template**: show it in the section in `template.html`.
4. **Test**: add a case to `tests/test_parsers.py`. If the tool's format is new, add a fixture
   to `tests/fixtures/make_fixtures.py` and rerun it.

## 7. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| `port 8080 is already in use` | Your own backend is running. Stop it, or use `--no-reset`. |
| `MySQL container ... is not running` | `docker compose up -d`. |
| `backend exited during startup` | Read `quality/output/<stage>/backend.log`. Usually the DB or a migration. |
| `seed users not found via /api/users` | `db/seed` was removed from `spring.flyway.locations`. |
| unit: `no test reports produced` | Compilation error: `quality/output/unit/maven.log`. |
| A stage stays NOT RUN after you set it up | The reason in the PDF says which check failed (env var not exported in this shell? `source ~/.bashrc`). |
| SonarQube container exits | `vm.max_map_count` too low (4.5). `docker compose logs sonarqube`. |
| Coverage 0% in SonarQube | The unit stage didn't run in this checkout, so `target/site/jacoco/jacoco.xml` is missing. |
| Blank or boxed characters in the PDF | `sudo apt install fonts-dejavu`. |
| `WeasyPrint is not installed` / pango errors | Section 1 (venv + `libpango`). |

## 8. What was and wasn't verified

Verified in the build environment:
- the 39 tests pass (parsers, model, rendering) on Python 3.10 with the exact versions pip installs there (Schemathesis 4.30.1, WeasyPrint 70) and on Python 3.13 (Schemathesis 4.35);
- ShellCheck is clean on every script;
- `run-quality.sh` ran end to end against a stand-in backend. The integration stage made
  all 147 calls and wrote valid JSONL. The contract stage ran real Schemathesis (4.30.1 and 4.35),
  including the custom check. The skipped stages reported their reasons. The PDF was built,
  and `--report-only`, `--update-baseline` and bad options behaved.

**Not run here:** Maven, JMeter, SonarQube and PIT. Their network sources were blocked in the
build environment. Their parsers are tested against files in the tools' documented formats,
and `plan.jmx` is valid XML, but nobody has loaded it in JMeter yet. Expect your first real
run of those stages to need small fixes. That's why section 4 says to open the plan in the
GUI first and to compare a quick run with JMeter's own dashboard.

## 9. Check your understanding

Answer these without looking before you present the pipeline:

1. What does `status.json` contain, and what is the difference between `skipped` and `failed`?
2. Why does every server stage wipe the database and restart the backend?
3. Which file decides that 89% line coverage is a FAIL? Which file reads the 89%?
4. What is the p95 of [10, 20, …, 100] with nearest rank, and why does the report use that method?
5. Why is the warm-up excluded, and how is "warm-up" defined in `jmeter.py`?
6. What does the baseline diff compare, and why won't `--update-baseline` run on a red build?
7. What would you change to add "number of open Sonar issues ≤ 20" as a gate?
