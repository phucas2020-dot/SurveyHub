# Continuous integration and deployment

## Implemented CI

`.github/workflows/ci.yml` defines `SurveyHub CI` with `contents: read`. Pushes to `main`, `develop` and `feature/**`, and pull requests targeting `main` or `develop`, trigger the workflow. Two jobs run on Ubuntu:

| Job | Steps |
|---|---|
| Build Backend | Checkout, setup .NET 8, Release build AuthService, SurveyService, ResponseService and ApiGateway |
| Build Frontend | Checkout, setup Node 24 with npm cache keyed by `frontend/package-lock.json`, `npm ci`, `npm run build` (TypeScript check and Vite bundle) |

The workflow does not execute the PowerShell smoke suites, `npm audit`, a .NET vulnerability audit, Docker image builds or cloud end-to-end tests. No cloud credential is required by the current build jobs. A green build is not equivalent to full acceptance.

## Automatic deployment (CD)

```mermaid
flowchart TD
    P[Push commit to develop] --> B[GitHub Actions: backend and frontend build]
    B --> C{CI status}
    C -->|Failure| X[Investigate; do not release]
    C -->|Success| R[Render auto-deploy when configured after CI]
    R --> D[Build Docker image or static bundle]
    D --> L[Live deployment]
    L --> V[Manual smoke and acceptance checks]
```

The Render services were configured using **After CI Checks Pass**. The frontend automatic deployment has been observed; individual backend auto-deploys after the same commit have not been evidenced. The application is deployed from `develop`, not `main`, at this baseline.

## Observed evidence (7 December 2026)

| Observation | Result |
|---|---|
| Security patch | Vite 6.3.6 to 6.4.6; local `npm audit` found 0 known vulnerabilities at execution time |
| Local build | Vite 6.4.6 build succeeded in 558 ms |
| Git | Commit `2623009` pushed to `origin/develop`, clean working tree |
| GitHub Actions | Success, 31 s total; backend 27 s, frontend 18 s |
| Render `surveyhub` | Same commit `2623009`, Live, trigger Auto-Deploy, 15.3 s |

These timings come from the owner's screenshots, not a fresh execution by the document author. Save original screenshots separately with timestamps and commit IDs. Do not include secret values or customer records in evidence. The earlier CI commit `02d2e20` also produced live initial deployments.

## Release and recovery procedure

- Make focused changes on the appropriate branch; review diffs and lockfile changes. Run builds and relevant smoke tests locally. Push to `develop` or use reviewed pull requests according to team policy.
- Inspect both CI jobs and Render Deploys; verify the deployed commit and trigger, not merely the service's health status. Do not use Manual Deploy when collecting evidence for automatic deployment.
- If a build fails, fix or revert the change. Render rollback/redeploy can restore an earlier application build if needed, but does not reverse database writes or necessarily restore a compatible configuration; assess before rollback. Do not roll back to a known vulnerable dependency or leaked secret.
- Merge to `main` only after acceptance and team review; coordinate a deployment branch change if required. No completed merge is claimed here.

Recommended future improvements: required branch protection/checks, CI smoke suites against an isolated test environment, dependency and secret scanning, container scanning, readiness tests and automated post-deploy verification. These are not part of the observed pipeline.
