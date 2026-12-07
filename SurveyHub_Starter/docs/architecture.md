# System architecture v1.0
Derived from Functional Specification v1.0; implementation design to follow.

```mermaid
flowchart TD
  C[Creator] --> F[React frontend]
  R[Anonymous respondent] --> F
  F --> G[Ocelot API Gateway]
  G --> A[AuthService]
  G --> S[SurveyService]
  G --> P[ResponseService]
  P -->|Authenticated internal HTTP| S
  A --> U[(users / emailKeys)]
  S --> V[(surveys / shareCodes)]
  P --> W[(responses)]
  subgraph Firestore single database
  U
  V
  W
  end
```
Each service owns its collections. Shared Firestore is logical isolation, not independent database-per-service. No direct cross-service database reads. Public clients use only gateway. Internal routes are not forwarded and must check X-Internal-Api-Key even if backend has a public hostname. JWT signature, issuer, audience, expiry and owner checked by each protected service.

Local ports: frontend 5173, gateway 7000, auth 7001, survey 7002, response 7003. Docker internal ports 8080. On Render configure HTTPS downstream hosts and ports 443 (not localhost). No secrets in config tracked by Git. Free hosting has a shared monthly quota; check before deploying four web services.

C4: Context = creators, respondents, SurveyHub. Container = frontend, gateway, 3 services, shared Firestore. Component diagram per backend: Controller -> Command/Query or Service -> Repository -> Firestore. Response service additionally uses Survey HTTP client. Draw separate sequence diagrams for login, publish, submit and results as implemented.
