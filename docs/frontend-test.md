# Frontend verification checklist

The UI calls only the Ocelot gateway. Start the existing backend with the ADC override and run `npm ci`, `npm run build`, then `npm run dev -- --strictPort` from `frontend`. Use `http://localhost:5173` (matches gateway CORS). The API base defaults to `http://localhost:7000`; set `VITE_API_BASE_URL` in a local environment file for other environments. Production static hosting must rewrite application routes, including `/s/*`, to `/index.html` and allow the actual frontend origin at the gateway. Never place backend secrets in VITE variables.

## Manual end-to-end test checklist (full run not evidenced)

| ID | Steps | Expected |
|---|---|---|
| UI01 | Register a unique email and matching passwords; try mismatch and duplicate email | Success only for valid account, readable error otherwise |
| UI02 | Login, view email, logout; try wrong password | Dashboard protected; session cleared on logout |
| UI03 | Create poll with two choices; try duplicate choices | Draft saved with valid data; duplicates rejected |
| UI04 | Create survey with choice and text; edit, save, reload details | Changes persist and question IDs retained |
| UI05 | Delete a separate draft after confirmation | Removed from dashboard |
| UI06 | Publish; copy public link; open in private browser | Anonymous form, immutable published questions |
| UI07 | Submit missing required answer, then three valid submissions (two A, one B) | Required check; only valid requests succeed |
| UI08 | View results and export CSV as creator | Total three, A 66.67%, B 33.33%, CSV downloads |
| UI09 | Close survey; reopen public link and try submitting from an earlier open form | Closed message; no new submissions; results retained |
| UI10 | Login as second account, attempt first account's detail/results URL | Access denied; no owner data shown |
| UI11 | Stop backend and refresh or submit | Readable error; no false success; recovery possible |
| UI12 | Repeat builder and public submission at mobile width (e.g. 390px) | Controls usable; no horizontal overflow |

Record actual results and screenshots after running. CSV is included; QR and expiry are optional P1 features not implemented in this baseline. This UI stores JWT in sessionStorage for a tab and uses server-side authorization for protected resources. A production hardening review is still needed.


## Evidence status

See [verification status](verification-status.md) for the observed results and outstanding tests. These procedures do not themselves establish a pass. Do not run write tests against a live dataset without permission.
