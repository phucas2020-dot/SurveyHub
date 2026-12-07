# Auth verification
Run Docker Compose with `docker-compose.yml` and `docker-compose.adc.yml` for local development. Use a random unique email at example.com (synthetic data only). Through Gateway port 7000:

| Request | Expected |
|---|---|
| POST /api/auth/register valid email and password | 201, id and email only |
| POST /api/auth/register same email, different case | 409 DUPLICATE_EMAIL |
| POST /api/auth/register password shorter than 8 | 400 VALIDATION_ERROR |
| POST /api/auth/login valid credentials | 200 token, expiresAt, user |
| POST /api/auth/login wrong password | 401 INVALID_CREDENTIALS |
| GET /api/auth/me without token | 401 UNAUTHORIZED |
| GET /api/auth/me Authorization: Bearer valid token | 200 id and email only |
| GET /api/auth/me invalid token | 401 UNAUTHORIZED |

Do not copy JWTs, ADC credentials, passwords or password hashes into screenshots or reports. The test script creates a synthetic account in the shared development database. Logout is implemented client-side in the frontend. Test concurrent duplicate registration and expired tokens separately before release. No production rate limiting or token revocation is implemented in this MVP.


## Evidence status

See [verification status](verification-status.md) for the observed results and outstanding tests. These procedures do not themselves establish a pass. Do not run write tests against a live dataset without permission.
