# Security design and operational review

Baseline: commit `2623009`, supplemented by owner-provided deployment evidence. This is a control inventory and limitation assessment, not a penetration-test certificate.

| Control | Implemented behavior / boundary |
|---|---|
| Password storage | ASP.NET Core `PasswordHasher<UserAccount>`; no plaintext password stored; account lookup via SHA-256 normalized email key |
| Authentication | HS256 JWT with `sub`, `jti`, issuer `SurveyHub.Auth`, audience `SurveyHub`, one-hour expiry; strict lifetime and algorithm validation |
| Authorization | Owner checks for private survey operations and results/export; authenticated user ID derived from JWT, not request body |
| Internal access | `X-Internal-Api-Key` checked in SurveyService with fixed-time comparison of SHA-256 digests; internal endpoints excluded from Ocelot routes |
| Validation | Server-side question/answer and lifecycle checks; atomic account uniqueness and publish reservation; full response write |
| Browser session | Tab-scoped `sessionStorage`; logout/expiry/401 clears token; no server-side revocation or refresh token |
| CORS / transport | Exact configured SPA origin at gateway, allowed headers/methods; hosted public HTTPS; CORS is not authorization |
| Credentials | Local ADC file mount; hosted JSON Secret Files and shared secret groups; no secrets in public VITE settings |
| CSV | Quoting/escaping plus apostrophe prefix for formula-like input; mitigates but does not prove elimination of spreadsheet injection |
| Error handling | Application JSON error codes/messages, no stack traces returned in handled errors |

## Secret management

Use `surveyhub-jwt` for Auth, Survey and Response; use `surveyhub-internal` for Survey and Response. Remove conflicting service-level values only after the group is linked, redeploy all affected services, then sign out/in. The owner reported completing the JWT change and successful login. Internal key rotation was reported configured, but a post-rotation cross-service acceptance test is still outstanding. Do not copy actual secrets to documentation, screenshots, Git or chat.

Firebase service account credentials remain unchanged at the owner's request. Earlier screenshots exposed credential material; the key list alone does not prove that the exposed key was revoked. Treat that risk as unresolved. Before use with real data, verify the old key ID has been revoked or replace the credential using a controlled rotation: create replacement, update affected services, verify reads/writes, revoke old key. Prefer short-lived workload identity where supported; this is not configured or evidenced here. Keep IAM least-privilege and review direct Firestore client rules separately.

## Repository and dependency checks

Owner-provided CMD evidence shows `git ls-files -- ".env" "*.pem" "*service-account*.json" "*firebase-adminsdk*.json" "*application_default_credentials*.json"` returned no matches at commit `2623009`, and the working tree was clean. The archive contains `.env.example`, not the local `.env` or ADC. This is a filename check, not content scanning or Git history scanning. A differently named credential, embedded secret or deleted historical secret could be missed. Do not interpret it as complete secret protection.

Local `npm audit` initially reported a high-severity Vite issue; Vite was pinned to 6.4.6 and a repeat audit reported 0 vulnerabilities. The frontend build and CI passed. This is a point-in-time npm result, not proof of no vulnerabilities across the application. The .NET dependency tree, base images and Git history have not been audited here. For future review, run `dotnet list <project> package --vulnerable --include-transitive` for each backend, review a dedicated secret scanner's redacted results and inspect Docker image advisories. Avoid blindly forcing dependency upgrades.

## Residual risk register

| Risk | Impact | Next action |
|---|---|---|
| Unverified revocation of old Firebase key | Unauthorized database access | Resolve before collecting real data; review IAM and logs |
| Shared database / service identity | Cross-service blast radius if compromised | Separate identities and stronger data isolation where feasible |
| No rate limits / lockout / anonymous duplicate controls | Brute-force, spam and quota exhaustion | Add rate limiting and abuse controls according to product scope |
| Browser-accessible JWT / no revocation | XSS could expose a live token; logout does not revoke it | Review CSP and token design; avoid unsafe HTML; add revocation if needed |
| Public backend hostnames | Gateway can be bypassed | Keep downstream authorization; restrict service ingress where feasible |
| Close/submit race | In-flight submission can complete after close | Introduce a coordinated write invariant if strict closure required |
| No verified retention/backup plan | Privacy and recovery risks | Define data handling, cleanup and backup policy |

The MVP should use synthetic demonstration data until these risks are reviewed. No claim of production-grade security is made.
