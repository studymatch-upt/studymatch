#!/usr/bin/env bash
# Stage 50: static analysis with SonarQube, then the numbers through its Web API.
#
# Needs a running SonarQube (docker compose --profile quality up -d, task P5-02) and a token.
# Uses the compiled classes and jacoco.xml left in backend/target by the unit stage, so run
# the unit stage first (run-quality.sh does).
#
# Outputs (quality/output/sonar/): measures.json, qualitygate.json, issues.json, files.json, maven.log
# Settings (env): SONAR_TOKEN (required), SONAR_HOST_URL (default http://localhost:9000),
#                 SONAR_PROJECT_KEY (default studymatch-backend)
set -uo pipefail
source "$(dirname "$0")/../lib/common.sh"
stage_begin sonar

SONAR_HOST_URL="${SONAR_HOST_URL:-http://localhost:9000}"
KEY="${SONAR_PROJECT_KEY:-studymatch-backend}"
[[ -n "${SONAR_TOKEN:-}" ]] || skip "SONAR_TOKEN is not set (task P5-03)"
curl -fs -m 5 "$SONAR_HOST_URL/api/system/status" | grep -q '"status":"UP"' \
    || skip "SonarQube is not reachable/UP at $SONAR_HOST_URL (task P5-02)"
[[ -f "$BACKEND_DIR/target/site/jacoco/jacoco.xml" ]] \
    || skip "backend/target/site/jacoco/jacoco.xml missing; run the unit stage first"

log "running the analysis (waits for the quality gate)"
( cd "$BACKEND_DIR" && ./mvnw -B -ntp org.sonarsource.scanner.maven:sonar-maven-plugin:sonar \
    -Dsonar.host.url="$SONAR_HOST_URL" -Dsonar.token="$SONAR_TOKEN" -Dsonar.projectKey="$KEY" \
    -Dsonar.coverage.jacoco.xmlReportPaths=target/site/jacoco/jacoco.xml \
    -Dsonar.qualitygate.wait=true ) > "$STAGE_DIR/maven.log" 2>&1
code=$?

api() { curl -fs -u "$SONAR_TOKEN:" "$SONAR_HOST_URL/api/$1" -o "$STAGE_DIR/$2"; }
METRICS="ncloc,functions,classes,complexity,cognitive_complexity,duplicated_lines_density,duplicated_lines,duplicated_blocks,sqale_index,sqale_debt_ratio,sqale_rating,reliability_rating,security_rating,bugs,vulnerabilities,code_smells,coverage,line_coverage,branch_coverage"
api "measures/component?component=$KEY&metricKeys=$METRICS" measures.json \
    || { stage_end failed 1 "could not read measures for $KEY; see quality/output/sonar/maven.log"; exit 1; }
api "qualitygates/project_status?projectKey=$KEY" qualitygate.json || true
api "issues/search?componentKeys=$KEY&resolved=false&s=SEVERITY&asc=false&ps=10" issues.json || true
api "measures/component_tree?component=$KEY&qualifiers=FIL&metricKeys=complexity,cognitive_complexity&s=metric&metricSort=complexity&asc=false&ps=10" files.json || true

if (( code != 0 )); then
    reason="sonar analysis exited with $code"
    grep -q "QUALITY GATE STATUS: FAILED" "$STAGE_DIR/maven.log" && reason="quality gate failed"
    stage_end failed "$code" "$reason"; exit 1
fi
stage_end ok 0
