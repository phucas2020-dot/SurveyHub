# API contract v1.1 — implemented baseline
Base URLs: local `http://localhost:7000`; hosted `https://surveyhub-gateway.onrender.com`. Baseline commit `2623009`. JSON camelCase. Protected calls: Authorization: Bearer <token>. Errors: {"code":"VALIDATION_ERROR","message":"Readable explanation"}. 400 invalid data, 401 unauthenticated, 403 forbidden, 404 missing/unpublished public resource, 409 state conflict or duplicate email, 503 unavailable dependency. Closed public link returns 409 SURVEY_CLOSED; UI shows closed message. 500 unexpected server error; gateway/hosting failures may return non-JSON errors (e.g. 502). No stack traces in application error responses. Clients should use the gateway for application APIs; direct service URLs exist for operations.

## Authentication (person 2)
| Method / path | Request | Success |
|---|---|---|
| POST /api/auth/register | {email,password} | 201 {id,email} |
| POST /api/auth/login | {email,password} | 200 {token,expiresAt,user:{id,email}} |
| GET /api/auth/me | none (JWT) | 200 {id,email} |
Normalize email; password 8–128 chars; confirm password in UI. JWT sub UUID, iss SurveyHub.Auth, aud SurveyHub, HS256, 1 hour expiry; signing secret shared securely among three services. Use ASP.NET password hasher. Logout clears token client side.

## Survey (person 3)
| Method / path | Request | Success |
|---|---|---|
| POST /api/surveys | SurveyInput | 201 Survey |
| GET /api/surveys | none | 200 Survey[] |
| GET /api/surveys/{id} | none | 200 Survey |
| PUT /api/surveys/{id} | SurveyInput | 200 Survey |
| DELETE /api/surveys/{id} | none | 204 |
| POST /api/surveys/{id}/publish | none | 200 Survey |
| POST /api/surveys/{id}/close | none | 200 Survey |
| GET /api/surveys/public/{code} | none, public | 200 PublicSurvey |

All except public GET require JWT and ownership where applicable. Create status draft, update/delete only draft, publish idempotent while published, close only published. Do not reopen. A SurveyInput example (new questions/options omit id; existing IDs are included when editing):
```json
{"type":"poll","title":"Preferred editor?","description":"","questions":[{"text":"Choose one","type":"choice","required":true,"options":[{"text":"VS Code"},{"text":"Visual Studio"}]}]}
```
Survey = SurveyInput with generated id on survey, questions and options, plus ownerId, status, shareCode (null in draft), createdAt, updatedAt. PublicSurvey = {id,type,title,description,questions}; never return ownerId. UI share link = frontend origin + /s/{shareCode}. Validate limits from functional spec: 1–20 questions, poll exactly one required choice, 2–10 unique choices, title 1–100, description <=500, question 1–200, option 1–100.

## Internal Survey API (person 3 + 4)
GET /internal/surveys/by-code/{code} and GET /internal/surveys/{id} return 200 Survey (includes ownerId/status). Require X-Internal-Api-Key, use secure comparison; invalid/missing key 401. Unknown code/id 404. ResponseService checks status itself for submission and owner for results. Never route via Gateway.

## Response (person 4)
POST /api/responses/public/{code} public; payload:
```json
{"answers":[{"questionId":"question-uuid","optionId":"option-uuid"},{"questionId":"text-question-uuid","answerText":"Example"}]}
```
201 {id,surveyId,submittedAt}. Verify survey published just before write; validate required, uniqueness of question IDs, valid options and text <=1000 chars. No partial response; 409 closed, 404 unknown/draft, 503 if SurveyService unavailable. Anonymous repeat submissions allowed.

GET /api/responses/surveys/{id}/results requires JWT owner verified via internal API. 200 example:
```json
{"surveyId":"survey-uuid","totalResponses":3,"questions":[{"questionId":"question-uuid","text":"Choose one","type":"choice","answeredCount":2,"options":[{"optionId":"option-uuid","text":"VS Code","count":1,"percentage":50},{"optionId":"other-uuid","text":"Visual Studio","count":1,"percentage":50}],"textAnswers":[]}]}
```
For text questions options=[] and textAnswers is string[]. Choice denominator = answeredCount, include zero vote options, 0% if none. Only owner sees results. CSV export is implemented (P1); expiry and QR are not implemented.


## CSV export (P1)

`GET /api/responses/surveys/{id}/export` — JWT owner only. Returns 200 with `text/csv; charset=utf-8` and attachment name `survey-{id}.csv`. UTF-8 BOM, header `responseId,submittedAt,questionId,question,answer`, one row per response per question. Unanswered optional values are blank. Cells are quoted, embedded quotes escaped and formula-like values prefixed with an apostrophe. Same authorization and dependency errors as results.

## Operational endpoints

`GET /health` on each service returns 200 with `service`, `status` and `scope`. The gateway reports `scope: starter` in this commit; the business services report `scope: liveness`. This is process liveness, not a Firestore or downstream integration test. Internal endpoints are accessible only directly to SurveyService with the correct key, not via a gateway route.

## Error contract notes

- Invalid registration fields: 400 `VALIDATION_ERROR`; duplicate normalized email: 409 `DUPLICATE_EMAIL`; login failure: 401 `INVALID_CREDENTIALS`.
- Invalid or missing bearer/internal credentials: 401 `UNAUTHORIZED`; non-owner: 403 `FORBIDDEN`; unknown resources: 404 `NOT_FOUND`; survey lifecycle conflict: 409 `STATE_CONFLICT`; closed public route: 409 `SURVEY_CLOSED`.
- Dependency failures: 503 `DEPENDENCY_UNAVAILABLE` (service error mapping); unexpected errors: 500 `INTERNAL_ERROR`. The gateway and platform can produce their own errors.
- Validation is server authoritative. Email max 254 characters; choice uniqueness is case-insensitive after trimming; text answers must be nonblank when provided, at most 1,000 characters before trimming. A missing optional answer is omitted, not an empty string. Existing question/option IDs must belong to the draft; new IDs are generated when omitted.
- Results and export enforce owner identity; the implementation does not require a published/closed state for owner results requests, although the UI presents results according to survey status.

Source anchors: three service `Controllers/`, `DTOs/`, `Program.cs`, validation and exception classes, `frontend/src/services/api.ts` and `backend/ApiGateway/ocelot.json`.
