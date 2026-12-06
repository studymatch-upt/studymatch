#!/usr/bin/env bash
# Stage 40: performance tests with Apache JMeter (non-GUI), baseline then load.
#
# Each run gets a freshly wiped DB and a freshly started backend, so the two are comparable.
# The first WARMUP seconds of each run are recorded but left out of the statistics.
#
# Outputs (quality/output/performance/): baseline.jtl, load.jtl, config.json, jmeter-*.log,
#   backend.log, data/{students,teachers}.csv  (+ html-baseline/, html-load/ with PERF_HTML=1)
#
# Settings (env)       default   meaning
#   JMETER_HOME        -         JMeter install dir (or have `jmeter` on PATH)
#   PERF_QUICK=1       0         short runs to try the stage out (numbers not meaningful)
#   PERF_HTML=1        0         also build JMeter's own HTML dashboards
#   BASELINE_USERS     1         LOAD_USERS     50
#   BASELINE_SECONDS   60        LOAD_SECONDS   180    (measured part, after warm-up)
#   WARMUP_SECONDS     30        LOAD_RAMPUP    30     THINK_MS  1000
set -uo pipefail
source "$(dirname "$0")/../lib/common.sh"
stage_begin performance

JMETER="${JMETER_HOME:+$JMETER_HOME/bin/jmeter}"
[[ -n "$JMETER" && -x "$JMETER" ]] || JMETER="$(command -v jmeter || true)"
[[ -n "$JMETER" ]] || skip "JMeter not found (install it and set JMETER_HOME or put jmeter on PATH, task P4-01)"
PLAN="$QUALITY_DIR/jmeter/plan.jmx"
[[ -f "$PLAN" ]] || skip "no test plan at quality/jmeter/plan.jmx"

if [[ "${PERF_QUICK:-0}" == "1" ]]; then
    : "${BASELINE_SECONDS:=20}" "${LOAD_SECONDS:=40}" "${WARMUP_SECONDS:=10}" "${LOAD_USERS:=10}" "${LOAD_RAMPUP:=10}"
fi
BASELINE_USERS="${BASELINE_USERS:-1}"; LOAD_USERS="${LOAD_USERS:-50}"
BASELINE_SECONDS="${BASELINE_SECONDS:-60}"; LOAD_SECONDS="${LOAD_SECONDS:-180}"
WARMUP_SECONDS="${WARMUP_SECONDS:-30}"; LOAD_RAMPUP="${LOAD_RAMPUP:-30}"; THINK_MS="${THINK_MS:-1000}"
(( LOAD_RAMPUP <= WARMUP_SECONDS )) || log "warning: ramp-up ($LOAD_RAMPUP s) is longer than the warm-up ($WARMUP_SECONDS s)"

read -r HOST PORT < <("$PY" -c 'import sys,urllib.parse as u; p=u.urlparse(sys.argv[1]); print(p.hostname, p.port or 80)' "$BASE_URL")
DATA="$STAGE_DIR/data"; mkdir -p "$DATA"
trap backend_stop EXIT

"$PY" -c 'import json,sys; json.dump({
  "quick": sys.argv[1] == "1", "think_ms": int(sys.argv[2]), "warmup_s": int(sys.argv[3]),
  "mix": "40% GET /students · 25% GET /profile · 15% GET /projects · 10% PUT /questionnaire · 5% POST /students · 5% GET /course-units",
  "runs": {"baseline": {"users": int(sys.argv[4]), "rampup_s": 1, "measured_s": int(sys.argv[5])},
           "load": {"users": int(sys.argv[6]), "rampup_s": int(sys.argv[7]), "measured_s": int(sys.argv[8])}}},
  open(sys.argv[9], "w"), indent=2)' \
  "${PERF_QUICK:-0}" "$THINK_MS" "$WARMUP_SECONDS" "$BASELINE_USERS" "$BASELINE_SECONDS" \
  "$LOAD_USERS" "$LOAD_RAMPUP" "$LOAD_SECONDS" "$STAGE_DIR/config.json"

# run_jmeter <name> <users> <rampup> <measured seconds>
run_jmeter() {
    local name="$1" users="$2" rampup="$3" measured="$4"
    if ! backend_start_fresh; then
        case "$BACKEND_ERROR" in
            *"exited during startup"*|*"not healthy"*) stage_end failed 1 "$BACKEND_ERROR"; exit 1 ;;
            *) skip "$BACKEND_ERROR" ;;
        esac
    fi
    mv "$STAGE_DIR/backend.log" "$STAGE_DIR/backend-$name.log" 2>/dev/null || true
    curl -s "$BASE_URL/api/users?role=STUDENT" | "$PY" -c 'import json,sys; print("\n".join(str(u["id"]) for u in json.load(sys.stdin)))' > "$DATA/students.csv"
    curl -s "$BASE_URL/api/users?role=TEACHER" | "$PY" -c 'import json,sys; print("\n".join(str(u["id"]) for u in json.load(sys.stdin)))' > "$DATA/teachers.csv"
    [[ -s "$DATA/students.csv" && -s "$DATA/teachers.csv" ]] || { stage_end failed 1 "could not read seed user ids"; exit 1; }

    local html=()
    [[ "${PERF_HTML:-0}" == "1" ]] && html=(-e -o "$STAGE_DIR/html-$name")
    log "$name: $users user(s), ramp-up ${rampup}s, ${WARMUP_SECONDS}s warm-up + ${measured}s measured"
    "$JMETER" -n -t "$PLAN" -l "$STAGE_DIR/$name.jtl" -j "$STAGE_DIR/jmeter-$name.log" "${html[@]}" \
        -Jhost="$HOST" -Jport="$PORT" -Jthreads="$users" -Jrampup="$rampup" \
        -Jduration=$((WARMUP_SECONDS + measured)) -Jthink_ms="$THINK_MS" -Jdatadir="$DATA" \
        -Jjmeter.save.saveservice.output_format=csv \
        -Jjmeter.save.saveservice.print_field_names=true \
        -Jjmeter.save.saveservice.timestamp_format=ms \
        > "$STAGE_DIR/jmeter-$name.out" 2>&1
    local code=$?
    backend_stop
    if (( code != 0 )) || [[ ! -s "$STAGE_DIR/$name.jtl" ]]; then
        stage_end failed "$code" "JMeter $name run failed; see quality/output/performance/jmeter-$name.log"
        exit 1
    fi
}

run_jmeter baseline "$BASELINE_USERS" 1 "$BASELINE_SECONDS"
run_jmeter load "$LOAD_USERS" "$LOAD_RAMPUP" "$LOAD_SECONDS"
stage_end ok 0
