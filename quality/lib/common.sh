# shellcheck shell=bash disable=SC2034
# Shared helpers for the quality stages. Source it, don't run it:
#   source "$(dirname "$0")/../lib/common.sh"
#
# Every stage writes  quality/output/<stage>/status.json  with
#   {"stage", "status": "ok" | "failed" | "skipped", "reason", "exit_code", "started_at", "finished_at"}
# build_model.py reads it: "skipped" becomes "NOT RUN" in the PDF, "failed" means the tool ran
# but exited non-zero (its outputs are still parsed).

QUALITY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REPO_ROOT="$(cd "$QUALITY_DIR/.." && pwd)"
BACKEND_DIR="$REPO_ROOT/backend"
OUTPUT_DIR="${QUALITY_OUTPUT_DIR:-$QUALITY_DIR/output}"
VENV="$QUALITY_DIR/.venv"
PY="${QUALITY_PYTHON:-$VENV/bin/python}"
[[ -x "$PY" ]] || PY="python3"

BASE_URL="${BASE_URL:-http://localhost:8080}"
DB_CONTAINER="${DB_CONTAINER:-group-matcher-mysql}"
DB_NAME="${DB_NAME:-group_matcher}"
DB_ROOT_PASSWORD="${DB_ROOT_PASSWORD:-root}"   # MYSQL_ROOT_PASSWORD in docker-compose.yml
NO_RESET="${NO_RESET:-0}"                      # 1 = use an already running backend, never wipe the DB

STAGE_STARTED_AT=""
BACKEND_PID=""
BACKEND_ERROR=""  # read by the stage scripts after backend_start_fresh fails

log()  { printf '[%s] %s\n' "${STAGE_NAME:-quality}" "$*"; }
now()  { date -u +%Y-%m-%dT%H:%M:%SZ; }

# stage_begin <name> : creates (and empties) quality/output/<name>/
stage_begin() {
    STAGE_NAME="$1"
    STAGE_DIR="$OUTPUT_DIR/$STAGE_NAME"
    rm -rf "$STAGE_DIR"
    mkdir -p "$STAGE_DIR"
    STAGE_STARTED_AT="$(now)"
    log "started"
}

# stage_end <ok|failed|skipped> [exit_code] [reason]  -> writes status.json
stage_end() {
    local status="$1" code="${2:-0}" reason="${3:-}"
    "$PY" -c 'import json,sys; json.dump(dict(zip(
        ["stage","status","exit_code","reason","started_at","finished_at"],
        [sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4], sys.argv[5], sys.argv[6]])),
        open(sys.argv[7], "w"), indent=2)' \
        "$STAGE_NAME" "$status" "$code" "$reason" "$STAGE_STARTED_AT" "$(now)" "$STAGE_DIR/status.json"
    log "$status${reason:+ ($reason)}"
}

# skip <reason> : record a skipped stage and exit 0 (a skipped stage is not a failure)
skip() { stage_end skipped 0 "$1"; exit 0; }

backend_healthy() { curl -fs -m 3 "$BASE_URL/actuator/health" 2>/dev/null | grep -q '"UP"'; }

port_8080_busy() { (exec 3<>/dev/tcp/127.0.0.1/8080) 2>/dev/null; }

# Wipes the database, starts the backend (the jar built by the unit stage, or mvnw as a fallback)
# and waits until it is healthy. With NO_RESET=1 it only checks the running backend.
# Returns non-zero with a message on failure; the caller decides to skip/fail.
backend_start_fresh() {
    if [[ "$NO_RESET" == "1" ]]; then
        backend_healthy && return 0
        BACKEND_ERROR="NO_RESET=1 but no healthy backend at $BASE_URL"; return 1
    fi
    if port_8080_busy; then
        BACKEND_ERROR="port 8080 is already in use; stop your backend (or run with --no-reset)"; return 1
    fi
    if ! command -v docker >/dev/null || ! docker ps --format '{{.Names}}' | grep -qx "$DB_CONTAINER"; then
        BACKEND_ERROR="MySQL container $DB_CONTAINER is not running (docker compose up -d)"; return 1
    fi

    log "wiping database $DB_NAME"
    if ! docker exec "$DB_CONTAINER" mysql -uroot -p"$DB_ROOT_PASSWORD" \
            -e "DROP DATABASE IF EXISTS $DB_NAME; CREATE DATABASE $DB_NAME;" 2>/dev/null; then
        BACKEND_ERROR="could not recreate database $DB_NAME"; return 1
    fi

    local jar="" candidate
    for candidate in "$BACKEND_DIR"/target/*.jar; do
        [[ -f "$candidate" && "$candidate" != *-plain.jar ]] && { jar="$candidate"; break; }
    done
    local log_file="$STAGE_DIR/backend.log"
    if [[ -n "$jar" ]]; then
        log "starting $(basename "$jar")"
        setsid java ${BACKEND_JAVA_OPTS:-} -jar "$jar" > "$log_file" 2>&1 &
    else
        log "no jar in backend/target (run the unit stage first); falling back to mvnw spring-boot:run"
        ( cd "$BACKEND_DIR" && exec setsid ./mvnw -q spring-boot:run ) > "$log_file" 2>&1 &
    fi
    BACKEND_PID=$!

    local i
    for i in $(seq 1 180); do
        backend_healthy && { log "backend up after ${i}s"; return 0; }
        if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
            BACKEND_ERROR="backend exited during startup, see $log_file"; BACKEND_PID=""; return 1
        fi
        sleep 1
    done
    BACKEND_ERROR="backend not healthy after 180 s, see $log_file"
    return 1
}

backend_stop() {
    if [[ -n "$BACKEND_PID" ]]; then
        log "stopping backend"
        kill -TERM -- "-$BACKEND_PID" 2>/dev/null || kill -TERM "$BACKEND_PID" 2>/dev/null || true
        local i
        for i in $(seq 1 20); do kill -0 "$BACKEND_PID" 2>/dev/null || break; sleep 1; done
        kill -KILL -- "-$BACKEND_PID" 2>/dev/null || true
        BACKEND_PID=""
    fi
}
