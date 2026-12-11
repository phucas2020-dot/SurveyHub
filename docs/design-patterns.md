# Design patterns and technology justification

Choices below explain the implementation in the submitted repository and its trade-offs. They are design rationale, not claims of benchmark results or historical team decisions that were not recorded.

| Pattern | Source evidence | Benefit | Cost / limitation |
|---|---|---|---|
| Microservice-style decomposition | Three business projects, independent Dockerfiles | Clear responsibility for auth, survey and response; separately deployable | HTTP latency, configuration and integration complexity; shared datastore weakens isolation |
| API Gateway | `ApiGateway/Program.cs`, `ocelot.json` | One client API origin, centralized routing and CORS | Additional network hop and failure point; downstream services still validate JWT |
| Logical CQRS | `SurveyCommands`, `SurveyQueries`, `ResponseCommands`, `ResponseQueries` | Makes state changes and read/analytics logic separately understandable and testable | Additional classes; no separate read store or event sourcing; no guaranteed scaling gain |
| Repository | `UserRepository`, `SurveyRepository`, `ResponseRepository` | Encapsulates Firestore queries, serialization and transactions away from controllers | Concrete repositories depend on Firestore; swapping persistence still needs changes, test doubles not included |
| Dependency injection | Service registrations in each `Program.cs` and constructor injection | Centralized construction and lifetime management; explicit dependencies | Misconfiguration fails at runtime/startup; concrete dependencies remain |
| DTO | `DTOs/` and frontend `types/index.ts` | Limits exposed fields, gives typed request/response contracts | Mapping duplication; API version evolution must be coordinated |
| Layered service structure | Controllers → services/commands/queries → repositories | Separates HTTP, validation/business rules and persistence | More files and abstractions for small features; not a complete Clean Architecture implementation |
| Typed HTTP client | `ResponseService.API/Services/SurveyClient.cs` | Encapsulates service-to-service contract, timeout and failure mapping | Tight synchronous dependency on SurveyService; no retry/circuit breaker implemented |

## Technology decisions and alternatives

**React and TypeScript** support a component-based SPA and typed API contracts. A static bundle avoids a dedicated frontend server. Alternatives include server-rendered ASP.NET views or a full-stack React framework; either could simplify some routing or improve server rendering, but this project uses a browser SPA and a separate REST backend. Vite enables fast local development and production bundling; dependencies must be maintained, as the Vite security patch illustrates.

**ASP.NET Core 8** supplies controllers, dependency injection, authentication middleware, configuration and HTTP support. A single modular monolith would be easier to deploy and could coordinate writes in one process, but separate services demonstrate the architectural separation required by the chosen coursework design. Ocelot implements routing without custom reverse proxy code; it is not responsible for business authorization in this implementation.

**Firestore** fits nested questions/options and answers as document structures. Transactions enforce account uniqueness and survey state changes, and managed hosting reduces database maintenance. Relational databases would offer explicit foreign keys and richer joins/reporting; Firestore instead relies on application-level integrity and in-memory aggregation. The chosen shared physical database is a compromise for the MVP; it should not be described as independent databases per service.

**JWT and password hashing** allow each service to validate creator identity without asking AuthService for every request. The shared HMAC secret is straightforward but any service with the key can mint tokens; asymmetric signing or an external identity provider would reduce that trust. The current app uses custom authentication, not Firebase Authentication.

**Docker, GitHub Actions and Render** provide consistent build environments, automated build checks and deployment from source. They simplify team setup and evidence collection; free hosting may sleep and a successful build does not guarantee correct runtime behavior. Local ADC and hosted secret injection are deliberately separate.

## Quality attributes and limits

Maintainability is supported by focused modules, typed DTOs and documented contracts. Security relies on server-side owner checks, validation and secret management. Reliability benefits from transactions within a service but not across close/submit. Performance is adequate as a design target for small demonstration datasets; no load test, SLA, scalability measurement or comparative benchmark has been supplied. The final acceptance decision belongs to the team after recorded tests.
