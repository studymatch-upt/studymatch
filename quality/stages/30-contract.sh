#!/usr/bin/env bash
# Stage 30: contract / property-based tests with Schemathesis.
#
# Wipes the DB, starts the backend, downloads the OpenAPI spec (springdoc, /v3/api-docs) and lets
# Schemathesis generate requests for every operation. Skipped until springdoc is added (task P9-01).
#
# Outputs (quality/output/contract/): openapi.json, junit.xml, report.json, schemathesis.log
# Settings (env): SCHEMATHESIS_SEED (default 20261202), SCHEMATHESIS_MAX_EXAMPLES (default 50),
#                 SCHEMATHESIS_PHASES (default examples,coverage,fuzzing,stateful)
set -uo pipefail
source "$(dirname "$0")/../lib/common.sh"
stage_begin contract

ST="$VENV/bin/schemathesis"
[[ -x "$ST" ]] || ST="$(command -v schemathesis || true)"
[[ -n "$ST" ]] || skip "schemathesis is not installed (quality/.venv/bin/pip install -r quality/requirements.txt)"

trap backend_stop EXIT
if ! backend_start_fresh; then
    case "$BACKEND_ERROR" in
        *"exited during startup"*|*"not healthy"*) stage_end failed 1 "$BACKEND_ERROR"; exit 1 ;;
        *) skip "$BACKEND_ERROR" ;;
    esac
fi

if ! curl -fs "$BASE_URL/v3/api-docs" -o "$STAGE_DIR/openapi.json"; then
    rm -f "$STAGE_DIR/openapi.json"
    skip "no OpenAPI spec at $BASE_URL/v3/api-docs (add springdoc-openapi, task P9-01)"
fi

SEED="${SCHEMATHESIS_SEED:-20261202}"
# shellcheck disable=SC2054  # "junit,json" is one argument on purpose
args=(run "$STAGE_DIR/openapi.json" --url "$BASE_URL"
      --checks all
      --phases "${SCHEMATHESIS_PHASES:-examples,coverage,fuzzing,stateful}"
      --max-examples "${SCHEMATHESIS_MAX_EXAMPLES:-50}"
      --seed "$SEED"
      --workers 1
      --request-timeout 10
      --report junit,json
      --report-junit-path "$STAGE_DIR/junit.xml"
      --report-json-path "$STAGE_DIR/report.json")

if [[ -f "$QUALITY_DIR/schemathesis/hooks.py" ]]; then
    export PYTHONPATH="$QUALITY_DIR/schemathesis${PYTHONPATH:+:$PYTHONPATH}"
    export SCHEMATHESIS_HOOKS=hooks
fi
config=()
[[ -f "$QUALITY_DIR/schemathesis/schemathesis.toml" ]] && config=(--config-file "$QUALITY_DIR/schemathesis/schemathesis.toml")

log "schemathesis ${args[*]:0:2} (seed $SEED)"
"$ST" --no-color "${config[@]}" "${args[@]}" > "$STAGE_DIR/schemathesis.log" 2>&1
code=$?

if [[ ! -f "$STAGE_DIR/report.json" ]]; then
    stage_end failed "$code" "schemathesis produced no report; see quality/output/contract/schemathesis.log"
    exit 1
fi
if (( code != 0 )); then
    stage_end failed "$code" "schemathesis found failures"
    exit 1
fi
stage_end ok 0
