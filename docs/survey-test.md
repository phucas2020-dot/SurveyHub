# SurveyService test guide

Apply patch to the root of the repository on feature/survey, after merging AuthService. Keep the existing local .env and docker-compose.adc.yml. Do not commit personal credentials.

1. `dotnet build backend/SurveyService.API`
2. `docker compose -f docker-compose.yml -f docker-compose.adc.yml up -d --build auth survey gateway`
3. `docker compose -f docker-compose.yml -f docker-compose.adc.yml ps`
4. Review `tests/survey-smoke.ps1`, unblock just that downloaded script if needed, then run `powershell -NoProfile -ExecutionPolicy RemoteSigned -File tests/survey-smoke.ps1` from the root.

The smoke test creates two synthetic accounts and a closed test poll, and deletes the additional mixed draft survey. It does not use real respondent data. Closed polls and accounts are retained as evidence; remove only test documents manually if necessary. Never run against a live production dataset without approval.

Expected: 32 HTTP checks and response assertions pass (4 auth setup calls and 28 survey checks). All actual results remain pending until executed. If a check fails, preserve its output and use `docker compose logs --tail 80 survey gateway` for diagnosis; do not disclose tokens, credential files or secrets.

Implementation: logical CQRS (separate read/write handlers, shared datastore); Firestore transactions enforce ownership/state transitions and atomic share code reservation. Public routes omit owner/status and return SURVEY_CLOSED on closed links. Internal endpoints use shared key, excluded from gateway routing. P1 CSV/expiry/QR and response submission are not implemented in this module. Firestore collections remain shared database, logically owned by services. Cross-service close/submit concurrency is not solved here.
