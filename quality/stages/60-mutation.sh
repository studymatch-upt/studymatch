#!/usr/bin/env bash
# Stage 60: mutation testing with PIT (pitest-maven).
#
# Skipped until the pitest-maven plugin is configured in backend/pom.xml (task P6-01); the
# scope (targetClasses / targetTests) lives there, not here.
#
# Outputs (quality/output/mutation/): mutations.xml, maven.log
set -uo pipefail
source "$(dirname "$0")/../lib/common.sh"
stage_begin mutation

grep -q "pitest-maven" "$BACKEND_DIR/pom.xml" 2>/dev/null \
    || skip "pitest-maven is not configured in backend/pom.xml (task P6-01)"

log "./mvnw test-compile pitest:mutationCoverage (slow)"
( cd "$BACKEND_DIR" && ./mvnw -B -ntp test-compile org.pitest:pitest-maven:mutationCoverage \
    -DoutputFormats=XML,HTML -DtimestampedReports=false ) > "$STAGE_DIR/maven.log" 2>&1
code=$?

if [[ ! -f "$BACKEND_DIR/target/pit-reports/mutations.xml" ]]; then
    stage_end failed "$code" "PIT produced no mutations.xml; see quality/output/mutation/maven.log"
    exit 1
fi
cp "$BACKEND_DIR/target/pit-reports/mutations.xml" "$STAGE_DIR/"
if (( code != 0 )); then
    reason="pitest exited with $code"
    grep -q "Mutation score of .* is below threshold" "$STAGE_DIR/maven.log" && reason="PIT mutation threshold not met"
    stage_end failed "$code" "$reason"; exit 1
fi
stage_end ok 0
