#!/usr/bin/env bash
# Runs both Postman collections with Newman and keeps the evidence in docs/postman/.
# Needs the backend running with the demo seed (default config) on $BASE_URL.
#   postman/run-postman.sh                 # http://localhost:8080
#   BASE_URL=http://localhost:8081 postman/run-postman.sh
set -uo pipefail
cd "$(dirname "$0")/.."
BASE_URL="${BASE_URL:-http://localhost:8080}"
OUT=docs/postman
mkdir -p "$OUT"

run() {   # $1 = collection file, $2 = report name
    npx -y -p newman@6 -p newman-reporter-htmlextra newman run "$1" \
        --env-var "baseUrl=$BASE_URL" \
        -r cli,junit,htmlextra \
        --reporter-junit-export "$OUT/$2-junit.xml" \
        --reporter-htmlextra-export "$OUT/$2-report.html" \
        --reporter-htmlextra-title "StudyMatch · $2"
}

status=0
run postman/StudyMatch-Integration.postman_collection.json integration || status=1
run security/StudyMatch-Security.postman_collection.json security || status=1
echo
echo "Reports: $OUT/integration-report.html, $OUT/security-report.html"
exit $status
