# Deployment and operations

Source baseline `2623009`. The observed frontend URL is `https://surveyhub-z2bi.onrender.com`; the API gateway URL is `https://surveyhub-gateway.onrender.com`. The hosted configuration described below reflects the conversation and repository, not an exported Render configuration. Check actual values in the dashboard before redeploying.

## Local Docker setup

Use the Windows CMD instructions in [README](../README.md). The checked-in `.env.example` is a template, not a usable secret configuration. The ADC override mounts the authorized local credential file read-only into each business container at `/run/secrets/google-adc.json`. It requires `ADC_FILE` in the local `.env`. Do not use personal ADC in cloud hosting. If a downloaded PowerShell script is blocked, inspect its content before unblocking just that file, not the whole machine's execution policy.

| Service | Local host port | Container port |
|---|---:|---:|
| Gateway | 7000 | 8080 |
| Auth | 7001 | 8080 |
| Survey | 7002 | 8080 |
| Response | 7003 | 8080 |
| Vite frontend | 5173 | Not containerized |

Compose binds backend ports to loopback; gateway route overrides use Compose service names and port 8080. Response uses `http://survey:8080`. The local SPA uses the gateway, not individual services. Each backend image uses a .NET 8 SDK build stage and ASP.NET 8 runtime stage. 

## Hosted deployment topology

| Render service | Type / root directory | Public URL |
|---|---|---|
| `surveyhub-auth` | Docker / `backend/AuthService.API` | `https://surveyhub-auth.onrender.com` |
| `surveyhub-survey` | Docker / `backend/SurveyService.API` | `https://surveyhub-survey.onrender.com` |
| `surveyhub-response` | Docker / `backend/ResponseService.API` | `https://surveyhub-response.onrender.com` |
| `surveyhub-gateway` | Docker / `backend/ApiGateway` | `https://surveyhub-gateway.onrender.com` |
| `surveyhub` | Static Site / `frontend` | `https://surveyhub-z2bi.onrender.com` |

The backend services were created in Singapore; the frontend is globally hosted. Auth is inside the Production project environment; other services were observed under Ungrouped Services. The original `surveyhub-frontend` static site was removed after the new URL worked. No custom domain is required.

For a fresh deployment, use branch `develop` for this baseline, Dockerfile `./Dockerfile` and build context `.` relative to each root. Use port 8080 and `/health` as an optional HTTP health check (the observed Auth deployment originally used the default check). Deploy Auth and Survey, then Response, Gateway and finally the SPA. Enable **After CI Checks Pass** where available. Review actual service URLs if Render assigns suffixes.

## Business service configuration

| Variable | Auth | Survey | Response | Value or source |
|---|---|---|---|---|
| `FIRESTORE_PROJECT_ID` | Yes | Yes | Yes | Authorized Firestore project ID |
| `JWT_SECRET` | Yes | Yes | Yes | Shared `surveyhub-jwt` Environment Group |
| `INTERNAL_API_KEY` | No | Yes | Yes | Shared `surveyhub-internal` Environment Group |
| `GOOGLE_APPLICATION_CREDENTIALS` | Yes | Yes | Yes | `/etc/secrets/render-service-account.json` |
| `PORT` | Yes | Yes | Yes | `8080` |
| `SURVEY_SERVICE_URL` | No | No | Yes | `https://surveyhub-survey.onrender.com` |

Add the service account JSON as a Render Secret File named `render-service-account.json`, not a source file. The credential must be authorized for Firestore reads/writes. A Cloud Datastore User role was selected in the setup process; current IAM bindings are not verified by the archive. Each service-specific variable of the same name must be removed when using a shared group so the old value cannot override the group. Both secrets must be random and at least 32 bytes/characters as applicable; do not publish actual values. The existing Firebase key was retained at the owner's request; see [security](security.md).

## Gateway configuration

Use `PORT=8080` and `FrontendOrigin=https://surveyhub-z2bi.onrender.com` (exact origin, no trailing slash). For each row below, create `Routes__N__DownstreamScheme=https`, `Routes__N__DownstreamHostAndPorts__0__Host=HOST` and `Routes__N__DownstreamHostAndPorts__0__Port=443`, replacing N and HOST using the table. Route ordering matches `ocelot.json`.

| N | Path family | HOST |
|---:|---|---|
| 0 | `/api/auth` | `surveyhub-auth.onrender.com` |
| 1 | `/api/auth/{everything}` | `surveyhub-auth.onrender.com` |
| 2 | `/api/surveys` | `surveyhub-survey.onrender.com` |
| 3 | `/api/surveys/{everything}` | `surveyhub-survey.onrender.com` |
| 4 | `/api/responses` | `surveyhub-response.onrender.com` |
| 5 | `/api/responses/{everything}` | `surveyhub-response.onrender.com` |

No JWT signing secret, internal key or Firestore JSON is needed by the gateway. Authorization is enforced downstream. Never add `/internal/*` to the gateway routes.

## Static site configuration

| Setting | Value |
|---|---|
| Branch | `develop` |
| Root | `frontend` |
| Build | `npm ci && npm run build` |
| Publish directory | `dist` |
| `VITE_API_BASE_URL` | `https://surveyhub-gateway.onrender.com` |
| `NODE_VERSION` | `24.21.0` (observed deployment) |
| Rewrite | `/*` to `/index.html`, action Rewrite |

Only the API URL is public application configuration. Vite variables are exposed to the browser bundle; never put credentials there. Update Gateway `FrontendOrigin` and redeploy if the frontend URL changes. Verify deep links `/s/{code}` after configuring the rewrite.

## Operational checks and troubleshooting

1. Open `/health` on the four backend hostnames. A 200 shows liveness only.
2. Sign in from the SPA and verify the owned list. On an approved test dataset, create/publish a synthetic survey, open the share link anonymously, submit a response, check results/export and close it. See [verification](verification-status.md).
3. HTTP 502/network errors can result from free-tier cold starts, invalid routing or upstream failure. Check all services' logs and exact gateway hosts; do not repeatedly resubmit a response when its outcome is uncertain.
4. The frontend aborts requests after 20 seconds; the ResponseService HTTP client times out after 15 seconds. Free-tier wake-up may exceed both. Warm services manually for a demo and allow recovery; this is not a production availability solution.
5. For session errors after JWT rotation, ensure all three business services use the same current group and have redeployed; sign out and back in. For 503 on response operations, check SurveyService URL, internal key and Firestore permissions. For browser-only failure, check actual CORS origin and DevTools without exposing tokens.
6. Review Render resource/usage limits and billing before ongoing use. Free hosting is not an uptime or cost guarantee; no high-availability or disaster-recovery test is claimed.
