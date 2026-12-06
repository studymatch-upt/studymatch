# Postman tests (Sprint 3 §7 and §12.2)

| Collection | Brief | Requests / assertions |
|---|---|---|
| `postman/StudyMatch-Integration.postman_collection.json` | §7 integration tests | 23 requests, 62 assertions |
| `security/StudyMatch-Security.postman_collection.json` (from #68) | §12.2 manual security tests | 11 requests, 24 assertions |

## What the integration collection covers

| Brief §7.1 | Folder | What is checked |
|---|---|---|
| Test 1 – Successful operation | 1 · Successful operation | `POST /api/students`: 201, `Location` header, every field echoed back |
| Test 2 – Invalid operation | 2 · Invalid operations | missing/out-of-range fields (400 + `fieldErrors`), grade 25 / attempt 0 (400), unknown id (404), malformed JSON (400), duplicate email (409); errors are `application/problem+json` with no stack trace |
| Test 3 – Persistence | 3 · Persistence | read the student back, update it, read again: stored data matches what was sent |
| Test 4 – Business workflow | 4 · Business workflow | course unit → grade → questionnaire → profile (uses both) → project with 13 students → competency weights; ids passed between requests in collection variables |
| Test 5 – Group generation | 5 · Group generation | 201 + `Location`; 13 students → groups of 4, 4, 5; every student in exactly one group; each group has an explanation; the same groups come back from `GET …/generations/{id}`, the history and the project detail; 3 students → 422 with the reason |

Each run tags its data with a unique value, so the collection can be run many times on the same database.
It relies on the demo seed (`db/seed`, loaded by default): teacher Ana and the 12 seeded students.

## Run it

Backend first: `docker compose up -d mysql` and `cd backend && ./mvnw spring-boot:run`.

**Postman app (for the screenshots):** Import → the collection file → *Run collection* → Run. Run the whole
collection in order; later requests use ids saved by earlier ones, so a single request sent on its own
may fail.

**Terminal (Newman, for the HTML/JUnit evidence):**

```bash
postman/run-postman.sh
```

Writes `docs/postman/integration-report.html`, `security-report.html` and JUnit XML for both.
