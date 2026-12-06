"""Append one integration-call record to a JSONL file.

Used by stages/20-integration.sh so that bash never has to escape JSON itself:

    python3 jsonl_append.py OUT_FILE ID GROUP NAME METHOD PATH EXPECTED ACTUAL \
        DURATION_S LOCATION REQUEST_BODY_OR_EMPTY RESPONSE_BODY_FILE
"""
import json
import sys
from datetime import datetime, timezone

MAX_BODY = 4000


def main(argv):
    (out, call_id, group, name, method, path, expected, actual,
     duration_s, location, request_body, response_file) = argv[1:13]
    try:
        with open(response_file, encoding="utf-8", errors="replace") as fh:
            response = fh.read()
    except OSError:
        response = ""
    if len(response) > MAX_BODY:
        response = response[:MAX_BODY] + f"\n… truncated ({len(response)} characters)"
    record = {
        "id": int(call_id),
        "group": group,
        "name": name,
        "method": method,
        "path": path,
        "request_body": request_body or None,
        "expected_status": int(expected),
        "actual_status": int(actual),
        "verdict": "PASS" if expected == actual else "FAIL",
        "duration_ms": round(float(duration_s) * 1000, 1),
        "location": location or None,
        "response_body": response,
        "timestamp": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
    with open(out, "a", encoding="utf-8") as fh:
        fh.write(json.dumps(record, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main(sys.argv)
