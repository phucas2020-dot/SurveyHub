# Verification and acceptance evidence

Source baseline: `2623009`. The source was inspected for documentation alignment. The test executions below are reported by the owner and evidenced by screenshots in the project conversation; they have not been independently rerun for this documentation package. Keep the original screenshots separately and record future runs with commit, environment, timestamp and result. The assigned testing member should complete the remaining acceptance checks.

## Evidence already observed

| Check | Environment | Observed result | Qualification |
|---|---|---|---|
| Auth smoke suite | Local Docker / Firestore | 8/8 HTTP checks, response checks passed | Earlier implementation commit |
| Survey smoke suite | Local Docker / Firestore | 32/32 HTTP checks, response contract passed | First closed-link assertion failed; subsequent run passed |
| Response smoke suite | Local Docker / Firestore | 32/32 HTTP checks, response contract and analytics passed | Earlier implementation commit |
| Auth smoke suite | Hosted Auth URL | 8/8 HTTP checks, response checks passed | Before later JWT rotation |
| Gateway, Auth, Survey, Response health | Render | Four services reported `status: up` | Liveness only |
| Frontend login | Render static site + gateway | Owner reported successful login after URL change and JWT rotation | Not a full UI acceptance run |
| Dependency audit | Local frontend | 0 npm vulnerabilities after Vite 6.4.6 upgrade | Point-in-time result |
| Build and deployment | GitHub Actions / Render | CI Success; frontend Auto-Deploy Live at `2623009` | Build checks only; backend CD not separately evidenced |
| Tracked filename check | Git `develop` | No matching credential filenames; clean working tree | Not history/content secret scanning |

Total local smoke checks observed: 72 (8 + 32 + 32), not necessarily 72 distinct functional scenarios; suites include setup checks. They predate the final frontend security commit. The hosted Auth run is separate and must not be counted as complete hosted testing.

## Acceptance still to record

| Requirement IDs from functional specification | Evidence needed |
|---|---|
| AUTH-01–04 / T01–T05 | Repeat auth tests after key rotation, verify expiry, logout, profile and cross-owner access |
| SUR-01–07 / T06–T10, T15–T16 | Create/update/delete draft, publish/repeat publish, share anonymous link, immutable published state and closure |
| RES-01–04 / T11–T12 | Public open, valid submission, invalid answer rejection/no partial write, anonymous behavior, internal API key after rotation |
| ANA-01–03 / T13–T14 | Three known submissions, counts and percentages including zero/optional denominators, safe text rendering, owner-only results |
| ANA-04 (P1) | Owner-only CSV, proper download, cells and formula-like text |
| UI-01–03 | Complete creator and respondent workflows at desktop/mobile widths; deep links, error/recovery states |
| T17–T18 | Integrated local/cloud workflows, dependency outage behavior, final evidence at release commit |

P1 expiry and QR are not implemented. P2 features remain excluded. No claim of all P0 acceptance tests passing is made. See the existing four test guides for procedure details.

## Recording template

| Test ID | Commit / environment | Expected | Actual | Result | Evidence |
|---|---|---|---|---|---|
| Example | To record | Defined in specification | To record | Not run | Screenshot/log reference |

Do not enter PASS until a test has been executed. Include failing runs and retests where relevant. Use synthetic test data and obtain approval for hosted write tests. Redact tokens, passwords, credential material and private records. Internal key rotation, dependency outage and remaining Firebase credential risk must be reviewed before production use with real data.
