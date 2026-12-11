# SurveyHub | AMD201

SurveyHub is a web-based poll and survey builder. Creators register, sign in, manage drafts, publish a shareable link, close surveys and inspect results. Respondents can submit answers anonymously without an account. The application includes CSV export as a P1 feature.

**Live application:** https://surveyhub-z2bi.onrender.com  
**API gateway:** https://surveyhub-gateway.onrender.com  
**Documentation baseline:** source commit `2623009` (develop), 7 December 2026. Deployment and test observations are recorded separately from source inspection.

## Features and scope

| Area | Implemented functionality |
|---|---|
| Accounts | Registration, login, profile, client-side logout and expiry handling |
| Survey management | Poll/survey creation, owner-only list/detail, draft update/delete, publish and close |
| Respondents | Public share links, single-choice and text questions, required-answer validation |
| Analytics | Response totals, per-question counts, choice percentages, text answers, owner-only CSV export |
| Infrastructure | Ocelot gateway, Firestore persistence, Docker Compose, GitHub Actions builds and Render hosting |

QR codes and scheduled expiration are not implemented. Anonymous repeat submissions are allowed. See [verification status](docs/verification-status.md) before declaring acceptance complete.

## Architecture

```mermaid
flowchart TD
    U[Creator / Respondent] --> F[React SPA]
    F -->|HTTPS REST| G[Ocelot API Gateway]
    G --> A[AuthService]
    G --> S[SurveyService]
    G --> R[ResponseService]
    R -->|Internal HTTP API| S
    A --> D[(Cloud Firestore)]
    S --> D
    R --> D
```

Three business services own separate collections in one Firestore database. The gateway routes public application APIs; the browser does not access Firestore directly. See [architecture](docs/architecture.md) and [database design](docs/database-design.md).

## Technology stack

| Layer | Technology / source version |
|---|---|
| UI | React 18.3.1, TypeScript 5.7.3, Vite 6.4.6 |
| Backend | ASP.NET Core / .NET 8, C# |
| Gateway | Ocelot 23.4.3 |
| Persistence | Google.Cloud.Firestore 4.7.0 |
| Authentication | ASP.NET Core PasswordHasher, JwtBearer 8.0.33, HS256 |
| Tooling | Node.js 24, npm lockfile, Docker, Git, GitHub Actions, Render |

## Run locally (Windows CMD)

Prerequisites: .NET 8 SDK, Node.js 24, Git, Docker Desktop (Linux engine), Google Cloud CLI, and authorized access to an existing Firestore database. Use a development project and synthetic data whenever possible.

From the repository root:

```cmd
gcloud auth application-default login
gcloud auth application-default set-quota-project YOUR_PROJECT_ID
powershell -NoProfile -ExecutionPolicy RemoteSigned -File tests/setup-local-auth.ps1
```

The setup script targets the original SurveyHub project and creates or updates local `.env`; if using another project, set `FIRESTORE_PROJECT_ID` in `.env` to that project after running the script. It preserves sufficiently long existing secrets and sets the local ADC path. Never commit `.env` or ADC files.

```cmd
docker compose -f docker-compose.yml -f docker-compose.adc.yml up -d --build
docker compose ps
cd frontend
npm ci
npm run build
npm run dev -- --strictPort
```

Open http://localhost:5173. The default gateway origin is http://localhost:7000. Backend health endpoints are on ports 7000 (gateway), 7001 (auth), 7002 (survey) and 7003 (response); append `/health`. Health checks measure liveness, not database readiness. Stop containers from the repository root with `docker compose -f docker-compose.yml -f docker-compose.adc.yml down`.

## Repository layout

```text
backend/ApiGateway/           Ocelot routing and CORS
backend/AuthService.API/      Accounts and JWT issuance
backend/SurveyService.API/    Survey CRUD and lifecycle (CQRS)
backend/ResponseService.API/  Submission, analytics and export (CQRS)
frontend/src/                 React pages, API client and types
docs/                         Architecture, API and operational guides
tests/                        PowerShell smoke scripts and setup helper
.github/workflows/ci.yml       Automated build workflow
```

## Documentation

| Document | Purpose |
|---|---|
| [Architecture](docs/architecture.md) | C4 context/container/component, lifecycle and service sequences |
| [API contract](docs/api-contract.md) | Routes, request/response contracts and authorization |
| [Database design](docs/database-design.md) | Firestore schema, indexes and integrity |
| [Deployment](docs/deployment.md) | Docker, Render settings and troubleshooting |
| [CI/CD](docs/ci-cd.md) | Build jobs, automatic deployment and evidence |
| [Security](docs/security.md) | Controls, configuration and outstanding risks |
| [Design patterns](docs/design-patterns.md) | Implementation choices and trade-offs |
| [Verification status](docs/verification-status.md) | Evidence and outstanding acceptance checks |
| [Auth](docs/auth-test.md), [Survey](docs/survey-test.md), [Response](docs/response-test.md), [Frontend](docs/frontend-test.md) | Test procedures |

## Development workflow

Feature branches (`feature/auth`, `feature/survey`, `feature/response`, `feature/frontend`) feed `develop`; merge to `main` only after acceptance and review. The deployed branch at the documentation baseline is `develop`. Original role assignments are in `Functional_Specification_v1.0.docx`; they are planned responsibilities, not proof of individual contributions.

Build CI and frontend automatic deployment have been observed succeeding. Smoke checks and manual acceptance are different types of evidence; do not claim a full production pass until integration testing and security review are complete. See [security](docs/security.md) for the remaining credential risk and [verification](docs/verification-status.md) for exact evidence scope.
