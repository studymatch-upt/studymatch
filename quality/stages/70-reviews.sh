#!/usr/bin/env bash
# Stage 70: review process metric from the GitHub REST API.
#
# Outputs (quality/output/reviews/): reviews.json
# Settings (env): GITHUB_TOKEN (required; fine-grained token with read access to pull requests),
#                 GITHUB_REPO (default studymatch-upt/studymatch), REVIEW_DAYS (default 30)
set -uo pipefail
source "$(dirname "$0")/../lib/common.sh"
stage_begin reviews

[[ -n "${GITHUB_TOKEN:-}" ]] || skip "GITHUB_TOKEN is not set (task P8-02)"
REPO="${GITHUB_REPO:-studymatch-upt/studymatch}"

if ! "$PY" "$QUALITY_DIR/tools/fetch_reviews.py" --repo "$REPO" --days "${REVIEW_DAYS:-30}" \
        --out "$STAGE_DIR/reviews.json" > "$STAGE_DIR/fetch.log" 2>&1; then
    stage_end failed 1 "$(tail -1 "$STAGE_DIR/fetch.log")"
    exit 1
fi
stage_end ok 0
