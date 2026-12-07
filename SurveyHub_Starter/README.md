# SurveyHub — team starter
This is a starter, not completed coursework. Business features, real authentication, Firestore connectivity and deployment are not yet implemented. Read Functional_Specification_v1.0.docx and docs/ before coding.

## Setup
1. Install .NET 8 SDK, Node.js 22, Git, Docker Desktop. Clone shared repository, copy starter contents to root without overwriting existing team work.
2. Copy .env.example to .env locally; never commit secrets. For real Firestore configure ADC and IAM separately; see docs/database-design.md.
3. `docker compose up --build` starts four placeholder backend containers. Or run `dotnet run --project backend/AuthService.API` (repeat for SurveyService.API, ResponseService.API, ApiGateway in separate terminals).
4. In frontend: `npm install` then `npm run dev`. Health URLs localhost:7000/health, 7001/health, 7002/health, 7003/health only indicate process liveness, not connected databases. API business routes not implemented yet.
5. Create develop from main, each member creates their feature branch from develop. Merge PRs to develop; only tested integration goes to main.

| Owner | Branch | Folder / task |
|---|---|---|
| 1 | feature/frontend | frontend; UI + mock contract then real calls |
| 2 | feature/auth | AuthService.API, ApiGateway, compose, CI and deployment |
| 3 | feature/survey | SurveyService.API; CRUD, state, public and internal APIs |
| 4 | feature/response | ResponseService.API; submit, analytics, cross-service tests |

Read docs/api-contract.md together; do not rename fields unilaterally. Each person owns a Dockerfile and evidence. Test happy and failure cases from spec. Pin/review dependencies and check vulnerabilities before deploying. CI and cloud config are deliberately not yet claimed completed. Build not run in authoring environment (no .NET SDK/Docker); verify locally before merging.
