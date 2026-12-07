# System architecture

Baseline: commit `2623009`. The implementation is a small, synchronous microservice-style system with one web UI, one API gateway, three ASP.NET Core business services and one shared Firestore database. The diagrams describe implemented behavior, not proposed optional features.

## C4 level 1 — System context

```mermaid
flowchart LR
    C[Creator] -->|Register, create, publish, view results| SH[SurveyHub system]
    R[Anonymous respondent] -->|Open link and submit answers| SH
    SH -->|Persist and retrieve data| DB[Google Cloud Firestore]
```

Creators authenticate with email/password; respondents do not need an account. The system is not a social network, identity verification service or real-time voting platform.

## C4 level 2 — Containers

```mermaid
flowchart TB
    B[Browser: creator or respondent]
    subgraph SH[SurveyHub]
        F[React SPA / Render Static Site]
        G[Ocelot Gateway / ASP.NET Core]
        A[AuthService.API]
        S[SurveyService.API]
        R[ResponseService.API]
    end
    D[(Cloud Firestore: shared database)]
    B -->|Load static assets| F
    B -->|HTTPS REST from SPA| G
    G -->|Auth routes| A
    G -->|Survey routes| S
    G -->|Response routes| R
    R -->|Internal GET + API key| S
    A -->|users, emailKeys| D
    S -->|surveys, shareCodes| D
    R -->|responses| D
```

The browser executes the SPA. Each business service has its own project and Dockerfile. Locally, services communicate over the Compose network; on Render, configured public HTTPS hostnames are used. Internal routes are not exposed through Ocelot, but SurveyService itself has a public hostname, so the internal key is still necessary. Collection ownership is logical rather than database-per-service physical isolation.

## C4 level 3 — Backend components

```mermaid
flowchart LR
    subgraph AuthService
        AC[AuthController] --> AS[AuthService]
        AS --> PH[IPasswordHasher]
        AS --> TS[TokenService]
        AS --> UR[UserRepository]
    end
    subgraph SurveyService
        SC[SurveysController] --> CMD[SurveyCommands]
        SC --> Q[SurveyQueries]
        IC[InternalSurveysController] --> Q
        CMD --> V[SurveyValidation]
        CMD --> SR[SurveyRepository]
        Q --> SR
    end
    subgraph ResponseService
        RC[ResponsesController] --> W[ResponseCommands]
        RC --> L[ResponseQueries]
        W --> AV[AnswerValidation]
        W --> RR[ResponseRepository]
        L --> RR
        W --> CL[SurveyClient]
        L --> CL
    end
    CL -->|HTTP| IC
    UR --> DB[(Firestore)]
    SR --> DB
    RR --> DB
```

ASP.NET dependency injection wires concrete repositories and handlers, Firestore clients and the typed HTTP client in each `Program.cs`. Survey and response commands/queries use the same underlying store; there is no event sourcing, message broker or asynchronous read model.

## Sequence — Login

```mermaid
sequenceDiagram
    actor C as Creator
    participant F as SPA
    participant G as Gateway
    participant A as AuthService
    participant D as Firestore
    C->>F: Enter email and password
    F->>G: POST /api/auth/login
    G->>A: Forward request
    A->>D: Read emailKeys then users
    D-->>A: Account and password hash
    A->>A: Verify hash, issue signed JWT
    A-->>G: 200 token, expiresAt, user
    G-->>F: Login response
    F->>F: Save sessionStorage and navigate to dashboard
    F->>G: GET /api/auth/me and GET /api/surveys with JWT
```

Invalid credentials return 401. Protected calls verify signature, issuer, audience and lifetime. A 401 on a token-bearing frontend request clears the tab session.

## Sequence — Publish survey

```mermaid
sequenceDiagram
    actor C as Creator
    participant F as SPA
    participant G as Gateway
    participant S as SurveyService
    participant D as Firestore
    C->>F: Publish draft
    F->>G: POST /api/surveys/{id}/publish with JWT
    G->>S: Forward request
    S->>D: Transaction: read survey, check owner/state
    S->>D: Reserve shareCode and set published atomically
    D-->>S: Commit
    S-->>G: 200 Survey DTO
    G-->>F: Published survey and shareCode
    F->>F: Construct current origin + /s/{shareCode}
```

Repeating publish on an already published survey returns the existing survey. Closed surveys cannot reopen.

## Sequence — Anonymous submission

```mermaid
sequenceDiagram
    actor U as Respondent
    participant F as SPA
    participant G as Gateway
    participant R as ResponseService
    participant S as SurveyService
    participant D as Firestore
    U->>F: Open /s/{code}
    F->>G: GET /api/surveys/public/{code}
    G->>S: Public survey request
    S->>D: Resolve shareCodes and surveys
    S-->>G: Public DTO
    G-->>F: Question definitions
    U->>F: Submit answers
    F->>G: POST /api/responses/public/{code}
    G->>R: Forward answers
    R->>S: GET /internal/surveys/by-code/{code} + key
    S-->>R: Survey state and questions
    R->>R: Validate answer IDs, types and required fields
    R->>S: Repeat state lookup immediately before write
    S-->>R: Current survey state
    R->>D: Create one response document
    R-->>G: 201 submission receipt
    G-->>F: Confirm successful submission
```

The second state read reduces but does not eliminate the race between close and response persistence; there is no cross-service atomic transaction.

## Sequence — Results and CSV

```mermaid
sequenceDiagram
    actor C as Creator
    participant F as SPA
    participant G as Gateway
    participant R as ResponseService
    participant S as SurveyService
    participant D as Firestore
    C->>F: View results or download CSV
    F->>G: GET /api/responses/surveys/{id}/results or /export with JWT
    G->>R: Forward request
    R->>S: GET /internal/surveys/{id} + key
    S-->>R: Owner ID and question definitions
    R->>R: Verify owner matches JWT sub
    R->>D: Query responses by surveyId
    D-->>R: Response documents
    R->>R: Aggregate or generate CSV
    R-->>G: 200 JSON or CSV
    G-->>F: Results or download
```

## State model

```mermaid
stateDiagram-v2
    [*] --> Draft: Create
    Draft --> Draft: Edit
    Draft --> [*]: Delete
    Draft --> Published: Publish
    Published --> Published: Repeat publish
    Published --> Closed: Close
```

Drafts are private; published surveys are readable and answerable by share code; closed surveys retain results but public GET and submission return 409. Published/closed structure is immutable. No scheduled expiry or reopen transition.

## Architecture boundaries and limitations

| Concern | Current design | Consequence |
|---|---|---|
| Persistence | Shared database, service-owned collections | Simpler coursework deployment; IAM and failure blast radius are shared |
| Service communication | Synchronous HTTP via `SurveyClient` | Straightforward contracts; dependency latency/failure affects response operations |
| Scaling | Independent processes; in-memory results aggregation | Separate deployments possible; large result sets need pagination/aggregation redesign |
| Availability | Render free web services | Cold starts may exceed client timeouts; no high-availability claim |
| Observability | ASP.NET logs and `/health` | Liveness only; no distributed tracing or readiness probe |

Source anchors: `backend/ApiGateway/ocelot.json`, each service `Program.cs`, `Controllers/`, `Commands/`, `Queries/`, `Repositories/`, `frontend/src/main.tsx`, `frontend/src/services/api.ts`.
