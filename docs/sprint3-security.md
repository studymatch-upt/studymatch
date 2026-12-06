# Sprint 3 - Security Assessment

Basic security assessment of the StudyMatch API (Sprint 3, section 12). We ran one automated scan with OWASP ZAP and a set of manual security tests in Postman, then fixed one of the findings and ran everything again.

Files:
- ZAP reports: [before](security/zap-report-before.html) and [after](security/zap-report-after.html) the fix
- Postman collection: [`security/StudyMatch-Security.postman_collection.json`](../security/StudyMatch-Security.postman_collection.json)
- URLs given to ZAP: [`security/zap-urls.txt`](../security/zap-urls.txt)

## 1. Automated scan - OWASP ZAP

**Setup:** ZAP 2.17.1 against the backend running locally (`http://localhost:8080`). An API has no links for ZAP to follow, so we imported the 12 API URLs from `security/zap-urls.txt` and then ran an **Active Scan** with the **API** policy (578 requests).

**Result before the fix:** 0 high, 1 medium, 1 low.

![ZAP alerts before the fix](security/zap-alerts-before.png)

### Alert 1 - X-Content-Type-Options Header Missing (Low) - real problem, fixed

| | |
|---|---|
| What it means | The responses don't send `X-Content-Type-Options: nosniff`, so a browser may try to "guess" the content type of a response instead of trusting `Content-Type` (MIME sniffing). |
| Affected component | Every API endpoint (`/api/students`, `/api/course-units`, `/api/students/{id}/profile`...), because no response sets the header. |
| Real problem? | Yes, but low risk: our responses are JSON and the main client is the mobile app, not a browser. It matters if the API is ever opened in a browser or used by a web frontend. |
| Action | Fixed. It is a cheap fix that applies to the whole API (see section 3). |

### Alert 2 - Spring Actuator Information Leak (Medium) - false positive in practice

| | |
|---|---|
| What it means | Spring Boot's `/actuator/health` endpoint is public. Actuator endpoints can expose information about the application and its infrastructure. |
| Affected component | `GET /actuator/health` |
| Real problem? | No. It only returns `{"groups":["liveness","readiness"],"status":"UP"}`, which tells nothing sensitive. `application.yml` only exposes `health`, and the dangerous endpoints (like `/actuator/env`, which could show passwords) are not exposed: our manual test S10 gets a 404. |
| Action | No change. The health endpoint is useful to check if the backend is running. In a real deployment it could be restricted to administrators. |

![Actuator alert details](security/zap-actuator-alert.png)

## 2. Manual security tests - Postman

11 requests with automated assertions (24 checks). Run with the backend on `{{baseUrl}}` (default `http://localhost:8080`).

| Test | Expected | Observed | Conclusion |
|---|---|---|---|
| S1 - SQL injection in search: `?search=' OR '1'='1` | Treated as normal text, no data leak | 200 with an empty list | Protected: Spring Data JPA uses query parameters, user text is never concatenated into SQL |
| S2 - SQL injection in the id: `/api/students/1 OR 1=1` | Rejected | 400, no internal details | Protected: the id must be a number |
| S3 - `<script>alert('xss')</script>` as a student name | Never executed | 201, stored and returned as plain text in a JSON response | Not exploitable in our API or mobile app (they never render HTML). Risk if a future web frontend renders the name as HTML: it must escape it |
| S4 - Read another student's profile without logging in | 401/403 in a real system | 200 | **Real problem (IDOR): there is no authentication yet** |
| S5 - Change another student without logging in | 401/403 in a real system | 200, change applied | **Same problem: anyone can modify data** |
| S6 - Grade 25 and attempt 0 | Rejected | 400 with an error for each field | Protected by Bean Validation |
| S7 - Name with 500 characters | Rejected | 400 (max 120) | Protected |
| S8 - Malformed JSON | 400 without internal details | 400 | Protected: no stack trace, SQL or class names in the response |
| S9 - Student that does not exist | 404 with a clean message | 404 | Protected |
| S10 - `/actuator/env` | Not exposed | 404 | Protected, and confirms that the ZAP Actuator alert is a false positive |
| S11 - Security headers present | `nosniff`, `no-store`, `DENY` | Failed before the fix, passes after | Evidence of the fix |

Before the fix (21 passed, 3 failed - all S11):

![Postman before](security/postman-before.png)
![Postman before - S11](security/postman-before-s11.png)

## 3. Corrective action - security headers

**Problem:** responses without security headers (ZAP alert 1, Postman S11).

**Change:** new `SecurityHeadersFilter` (`backend/.../config/`) that adds three headers to every response, including error responses:

| Header | Why |
|---|---|
| `X-Content-Type-Options: nosniff` | Browsers must not guess the content type (the ZAP alert) |
| `Cache-Control: no-store` | Responses contain personal data (grades, profiles) and should not be cached |
| `X-Frame-Options: DENY` | Responses can't be embedded in a frame (clickjacking) |

Because it is a filter, it also covers the endpoints added later in the sprint.

**Verification:**
- `SecurityHeadersIntegrationTest` (2 tests): headers on a successful response and on a 404. `./mvnw clean test` → 116 tests, BUILD SUCCESS.
- Postman: 24 passed, 0 failed.
- ZAP: the X-Content-Type-Options alert is gone (0 high, 1 medium, 0 low)

![Postman after](security/postman-after.png)
![Postman after - S11](security/postman-after-s11.png)
![ZAP alerts after the fix](security/zap-alerts-after.png)

## 4. Known limitations

- **No authentication.** Any client can read and change any data (S4, S5). This is the most important limitation. The plan is Spring Security with roles (student, teacher, admin), so a student can only see and change their own data and only teachers can generate groups.
- **Development credentials** for MySQL are written in `application.yml` and `docker-compose.yml`. Fine for local development; in production they must come from environment variables (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD` are already supported).
- **No rate limiting**, so a client could send many requests in a short time.
- Free text (like names) is stored as it is. Any future web frontend must escape it when showing it (S3)

## 5. What we learned

Testing early helped: the scan and the manual tests were done while the rest of the sprint was still being built, so the fix (a filter for the whole API) also protects the endpoints added later. ZAP found configuration problems quickly, but the most important problem (no authentication) only showed up in the manual tests, so both kinds of testing are needed