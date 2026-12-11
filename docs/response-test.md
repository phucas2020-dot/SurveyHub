# ResponseService verification

Run from repository root after the Auth and Survey modules have passed their tests.

```cmd
dotnet build backend/ResponseService.API
docker compose -f docker-compose.yml -f docker-compose.adc.yml up -d --build
powershell -NoProfile -ExecutionPolicy RemoteSigned -File tests/response-smoke.ps1
```

The smoke script performs 32 HTTP checks through Gateway, creates two synthetic test users and one survey, and validates anonymous submission, required questions, unknown and duplicate IDs, incorrect option ownership, text limits, absence of partial writes, percentages (including optional-answer denominators), zero votes, ownership, closed survey behavior and CSV. No real respondent data is needed. Test records remain in the shared development database. Do not claim PASS until the script completes successfully.

## Implemented P1 API extension

`GET /api/responses/surveys/{id}/export` — JWT owner only; 200 `text/csv` attachment. Same owner validation as results. UTF-8 CSV, one row per response and question (blank for unanswered optional questions), columns `responseId,submittedAt,questionId,question,answer`. Quote all cells and prefix spreadsheet-formula-like values with an apostrophe. 401/403/404/503 follow the existing contract.

## Scope and limitations

The command checks publication immediately before writing; a request already in flight can still race with Close across services as documented in the functional specification. Anonymous repeats are permitted. Results and CSV query all responses for a survey in memory (MVP only). No real identities or IPs are stored. Production credentials must be configured separately from local ADC. A stopped/unavailable SurveyService returns 503; this scenario needs a separate manual test (stop `survey`, attempt submit/results, then restart `survey`).


## Evidence status

See [verification status](verification-status.md) for the observed results and outstanding tests. These procedures do not themselves establish a pass. Do not run write tests against a live dataset without permission.
