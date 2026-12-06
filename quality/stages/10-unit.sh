#!/usr/bin/env bash
# Stage 10: unit + integration tests (Surefire/Failsafe) and JaCoCo coverage.
#
# Runs `./mvnw clean verify` with test failures ignored, so a red test still produces the
# coverage report and the jar the later stages start. The coverage gate (jacoco:check),
# if configured, can still make Maven exit non-zero: the stage is then "failed" but its
# outputs are parsed anyway.
#
# Outputs (quality/output/unit/): surefire/*.xml, failsafe/*.xml, jacoco.xml, maven.log
set -uo pipefail
source "$(dirname "$0")/../lib/common.sh"
stage_begin unit

[[ -x "$BACKEND_DIR/mvnw" ]] || skip "backend/mvnw not found or not executable (chmod +x backend/mvnw)"

log "./mvnw clean verify (this takes a while)"
( cd "$BACKEND_DIR" && ./mvnw -B -ntp clean verify -Dmaven.test.failure.ignore=true ) > "$STAGE_DIR/maven.log" 2>&1
code=$?

mkdir -p "$STAGE_DIR/surefire" "$STAGE_DIR/failsafe"
cp "$BACKEND_DIR"/target/surefire-reports/TEST-*.xml "$STAGE_DIR/surefire/" 2>/dev/null || true
cp "$BACKEND_DIR"/target/failsafe-reports/TEST-*.xml "$STAGE_DIR/failsafe/" 2>/dev/null || true
cp "$BACKEND_DIR/target/site/jacoco/jacoco.xml" "$STAGE_DIR/jacoco.xml" 2>/dev/null || true

if ! compgen -G "$STAGE_DIR/surefire/*.xml" >/dev/null && ! compgen -G "$STAGE_DIR/failsafe/*.xml" >/dev/null; then
    stage_end failed "$code" "no test reports produced; see quality/output/unit/maven.log"
    exit 1
fi
if (( code != 0 )); then
    reason="mvnw exited with $code"
    grep -q "Coverage checks have not been met" "$STAGE_DIR/maven.log" && reason="coverage gate (jacoco:check) not met"
    grep -q "COMPILATION ERROR" "$STAGE_DIR/maven.log" && reason="compilation error"
    stage_end failed "$code" "$reason"
    exit 1
fi
stage_end ok 0
