"""Schemathesis hooks for StudyMatch (loaded through the SCHEMATHESIS_HOOKS env var).

Custom check: every 4xx response must be an RFC 9457 problem detail, the error format
GlobalExceptionHandler promises. Catches errors that bypass the handler and come back
in Spring's default shape ({"timestamp", "error", "path"}).

To switch the check off for a run: rename or delete this file.
"""
import json

import schemathesis


@schemathesis.check
def problem_detail_shape(ctx, response, case):
    if not 400 <= response.status_code < 500:
        return None
    content_type = response.headers.get("content-type", response.headers.get("Content-Type", ""))
    if isinstance(content_type, list):
        content_type = content_type[0] if content_type else ""
    if "application/problem+json" not in content_type:
        raise AssertionError(
            f"{response.status_code} response has Content-Type '{content_type}', expected application/problem+json")
    try:
        body = json.loads(response.content or b"{}")
    except ValueError:
        raise AssertionError("problem detail body is not valid JSON")
    missing = [key for key in ("status", "title") if key not in body]
    if missing:
        raise AssertionError(f"problem detail is missing {', '.join(missing)}")
    if body["status"] != response.status_code:
        raise AssertionError(f"body status {body['status']} differs from HTTP status {response.status_code}")
    return None
