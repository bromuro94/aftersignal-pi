# AfterSignal for Pi — proof-of-life check-in & succession

**Pi Next Hackathon** (deadline **5 Jan 2027, 23:59 PST**, 200,000 USDT, only 5 winners).
Builder: **Ivan Ghisleni** (Italy, solo).

> ⚠️ **Ivan: a Pi account is required and has NOT been created here.** No account,
> credentials, app registration, or submission was made by the agent. You must:
> install Pi Browser → create/verify your Pi account → open the Developer Portal
> inside Pi Browser → register for the hackathon + register the app (Testnet first,
> then Mainnet) → put the Server API Key + validation key in server env (never chat).

## What it is
A Pioneer checks in periodically ("I'm here"). If they go silent past their
interval **+ grace period**, and a **quorum of named guardians** attests they're
unreachable, the named **successor** can claim release of the owner's pre-written
instructions. Separation of duties: successor ≠ guardian ≠ owner.
**It never holds or moves Pi** — Pi apps cannot debit a user wallet on a timer.
Never put seed phrases/passwords in the sealed note.

## Run
```bash
npm test            # 9 core-logic tests (node:test, zero deps)
npm start           # http://localhost:3000  (static + /api/* backend stub)
```
Open in a desktop browser for demo mode; open via Pi Sandbox / Pi Browser for real
Pi auth + payments. Sandbox is default (`?sandbox=0` for production — only after
production URL + `validation-key.txt` are registered; see docs/RESEARCH.md).

## Structure
- `index.html` + `src/styles.css` — mobile-first UI (Pi Browser viewport)
- `src/core.js` — pure plan/status/quorum/hash-chain/payment-intent logic (tested)
- `src/pi.js` — Pi SDK wrapper: `Pi.init({version:"2.0",sandbox})`,
  `Pi.authenticate(['username','payments'], onIncompletePaymentFound)`,
  `Pi.createPayment(...)` with backend approve/complete callbacks
- `src/app.js` — dashboard, guardian attest, successor claim, demo clock, export/import
- `server.js` — zero-dep backend: `/api/verify` (→ Pi `/v2/me`),
  `/api/payments/approve|complete|incomplete` (→ Pi Platform API, `Key <PI_API_KEY>`),
  `/validation-key.txt`. Without `PI_API_KEY`, `/api/*` returns **501** — no fake success.
- `privacy.html`, `assets/logo.svg` (original mark, no Pi trademarks), `validation-key.txt` (placeholder)
- `SUBMISSION.md`, `docs/RESEARCH.md`, `docs/VIDEO_COMMUNITY_PLAN.md`, `docs/REACTIVE_LAYER.md`

## Status / honesty
Working: full local plan lifecycle, status ladder
ACTIVE→DUE_SOON→REMINDED→GRACE→RELEASE_READY→RELEASED, quorum, hash-chained log,
Pi SDK integration code, backend handshake code, tests.
Not yet (needs Ivan's Pi account): Sandbox auth/payment run, app registration,
production URL + domain validation, preview images from Pi Browser, submission.
Plan data is localStorage-only in this build; a production version needs encrypted
server storage + notifications (roadmap in SUBMISSION.md).
