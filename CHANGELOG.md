# Changelog

All notable changes to StudyMatch, by sprint.

## [1.0.0] - 2026-12-06 - Sprint 3: automatic group formation and software quality

### Added
- Automatic group formation: groups of 4 or 5 students (`GroupSizePlanner`), impossible class sizes rejected with 422.
- Competency-based matching strategy (`CompetencyMatchingStrategy`): weighted score per student, snake distribution for balance, coverage check of the important competencies. Documented in `docs/sprint3-matching-strategy.md`.
- Configurable competency weights per project (team-defined feature) and `PUT /api/projects/{id}/weights`.
- Group generations: generate again after data changes and consult previous results (`/api/projects/{id}/generations`).
- Explanation of each group (`GroupExplainer`): competency averages, balance against the other groups, what each student brings, missing competencies and students without data.
- Demo dataset with 23 students (`demo` profile).
- Mobile app: teacher journey (create project, choose students and weights, generate and view groups), admin area.
- Postman integration collection with Newman reports (`postman/`, `docs/postman/`).
- JMeter performance tests (baseline and load), JaCoCo, SonarQube and PIT mutation analysis, quality pipeline (`quality/run-quality.sh`) and analysis in `docs/sprint3-quality-analysis.md`.
- Security assessment with OWASP ZAP and manual Postman tests (`docs/sprint3-security.md`, `security/`).

### Changed
- Group size is decided by the planner (4 or 5); the Sprint 1 `groupSize` is kept only for older clients.
- API integration tests moved to the `controller` test package.

### Fixed
- Security headers (`X-Content-Type-Options`, `Cache-Control`, `X-Frame-Options`) on every API response.

### Known limitations
- No authentication or roles yet: any client can read and change data.
- Coverage gaps in a group are reported, not fixed automatically.


## Sprint 2 - Student profile and cold start
- Student information, course units with competency weights, grades with repeated attempts.
- Cold-start questionnaire (18 statements in the app, one value per competency in the API).
- Competency profile (`ProfileCalculator`): questionnaire and grades combined with the α weight.
- Mobile app (Expo): demo students, profile radar and bars, profile origin indicator, add grade.

## Sprint 1 - Project setup
- Spring Boot backend, MySQL with Docker Compose, Flyway.
- Projects and simple balanced group formation; React web prototype.
- Team workflow: Issues, branches, pull requests and reviews.