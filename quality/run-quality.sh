#!/usr/bin/env bash
# StudyMatch quality pipeline: runs the stages, then builds the PDF report.
#
#   quality/run-quality.sh                     every stage, then the report
#   quality/run-quality.sh --only unit         one stage (repeatable); other sections keep their last output
#   quality/run-quality.sh --skip performance  everything except a stage (repeatable)
#   quality/run-quality.sh --report-only       rebuild the PDF from the existing outputs
#   quality/run-quality.sh --no-reset          use an already running backend, never wipe the DB (CI)
#   quality/run-quality.sh --update-baseline   after a green run, save it as the regression baseline
#
# Stages: unit integration contract performance sonar mutation reviews
# A stage whose tool isn't set up yet is recorded as "not run" with the reason; it never
# stops the pipeline. The exit code is non-zero when the report's verdict is FAIL.
set -uo pipefail
source "$(dirname "$0")/lib/common.sh"

ALL=(unit integration contract performance sonar mutation reviews)
declare -A SCRIPT=([unit]=10-unit.sh [integration]=20-integration.sh [contract]=30-contract.sh
                   [performance]=40-performance.sh [sonar]=50-sonar.sh [mutation]=60-mutation.sh
                   [reviews]=70-reviews.sh)
ONLY=(); SKIP=(); REPORT_ONLY=0; UPDATE_BASELINE=0

usage() { sed -n '2,13p' "$0" | sed 's/^# \{0,1\}//'; exit "${1:-0}"; }
is_stage() { [[ -n "${SCRIPT[$1]:-}" ]] || { echo "unknown stage: $1 (stages: ${ALL[*]})" >&2; exit 2; }; }

while (( $# )); do
    case "$1" in
        --only) is_stage "${2:-}"; ONLY+=("$2"); shift 2 ;;
        --skip) is_stage "${2:-}"; SKIP+=("$2"); shift 2 ;;
        --report-only) REPORT_ONLY=1; shift ;;
        --no-reset) export NO_RESET=1; shift ;;
        --update-baseline) UPDATE_BASELINE=1; shift ;;
        -h|--help) usage 0 ;;
        *) echo "unknown option: $1" >&2; usage 2 ;;
    esac
done

if [[ ! -x "$VENV/bin/python" ]]; then
    echo "Python venv missing. Create it once:" >&2
    echo "  python3 -m venv quality/.venv && quality/.venv/bin/pip install -r quality/requirements.txt" >&2
    exit 2
fi
mkdir -p "$OUTPUT_DIR"
contains() { local x; for x in "${@:2}"; do [[ "$x" == "$1" ]] && return 0; done; return 1; }

STARTED=$(date +%s)
if (( ! REPORT_ONLY )); then
    "$PY" "$QUALITY_DIR/tools/collect_env.py" "$REPO_ROOT" "$OUTPUT_DIR/env.json"
    for stage in "${ALL[@]}"; do
        if (( ${#ONLY[@]} )) && ! contains "$stage" "${ONLY[@]}"; then
            continue                                   # --only: other stages keep their last output
        fi
        if (( ${#SKIP[@]} )) && contains "$stage" "${SKIP[@]}"; then
            STAGE_NAME="$stage"; STAGE_DIR="$OUTPUT_DIR/$stage"; rm -rf "$STAGE_DIR"; mkdir -p "$STAGE_DIR"
            STAGE_STARTED_AT="$(now)"; stage_end skipped 0 "skipped with --skip $stage"
            continue
        fi
        echo
        echo "=================== $stage ==================="
        bash "$QUALITY_DIR/stages/${SCRIPT[$stage]}" || true   # a failed stage doesn't stop the pipeline
    done
fi

echo
echo "=================== report ==================="
baseline_flag=()
(( UPDATE_BASELINE )) && baseline_flag=(--write-baseline)
"$PY" "$QUALITY_DIR/report/build_model.py" --output-dir "$OUTPUT_DIR" "${baseline_flag[@]}" || exit 2
"$PY" "$QUALITY_DIR/report/make_report.py" --data "$OUTPUT_DIR/model.json" \
    --out "$OUTPUT_DIR/quality-report.pdf" --html "$OUTPUT_DIR/quality-report.html" || exit 2

STAMP="$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUTPUT_DIR/history/$STAMP"
cp "$OUTPUT_DIR/model.json" "$OUTPUT_DIR/quality-report.pdf" "$OUTPUT_DIR/history/$STAMP/"

VERDICT="$("$PY" -c 'import json,sys; print(json.load(open(sys.argv[1]))["meta"]["verdict"])' "$OUTPUT_DIR/model.json")"
echo
echo "Verdict: ${VERDICT^^}   ($(( $(date +%s) - STARTED )) s)"
echo "Report:  $OUTPUT_DIR/quality-report.pdf"
[[ "$VERDICT" != "fail" ]]
