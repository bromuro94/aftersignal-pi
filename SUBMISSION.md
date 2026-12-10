# SUBMISSION DRAFT — Pi Next Hackathon (do not submit until Ivan registers)

- **App name (EN):** AfterSignal — Proof-of-Life Check-In
- **Tagline:** Check in to prove you're well. If you go silent, your guardians and
  successor make sure your instructions reach the right person.
- **Team:** Ivan Ghisleni (Italy, solo) — *Ivan must register in Developer Web
  Console Hackathon tab; one member submits by 5 Jan 2027 23:59 PST.*
- **Route:** Standard Pi app (not SoloHost).

## Description (EN, for console)
Millions of Pioneers hold Pi and digital accounts their families know nothing
about. If something happens to them, that knowledge is lost. AfterSignal is a
proof-of-life check-in app: set a check-in interval, name a successor and
guardians, and write sealed instructions. Each check-in resets the clock. If you
miss your deadline, a grace period starts and guardians can attest you're
unreachable. Only after grace ends AND a guardian quorum agrees can your
successor claim your instructions. AfterSignal never custodies funds and never
asks for seed phrases — it protects the information layer every Pioneer needs.

## Pi integration
Pi SDK 2.0 (`sdk.minepi.com/pi-sdk.js`): `Pi.authenticate` (username+payments
scopes, incomplete-payment handling), backend identity verification via Platform
API `/me`, User-to-App payment for optional Guardian Plus with server-side
approve/complete. Sandbox-first; production URL + validation-key.txt per Pi docs.

## What's built / roadmap
Built: full lifecycle, quorum + separation of duties, hash-chained check-in log,
guardian/successor dashboard, demo clock, export/import, privacy policy, tests (9/9).
Roadmap: encrypted server-side plan storage, Pi in-app notifications for reminders,
guardian invites by username, Mainnet listing. Automation research: Reactive
Network reactive contracts for cross-chain triggers (off-Pi layer, declared openly
in docs/REACTIVE_LAYER.md — not part of the Pi app itself).

## Checklist before submitting (Ivan)
- [ ] Pi account + Pi Browser; Developer Web Console hackathon registration
- [ ] Register Testnet app → Sandbox test auth + 1 test payment end-to-end
- [ ] Register Mainnet app, HTTPS production URL, validation-key.txt, real U2A payment
- [ ] Preview images (Pi Browser screenshots), logo (assets/logo.svg), privacy URL
- [ ] Public demo video ≤3 min (docs/VIDEO_COMMUNITY_PLAN.md script)
- [ ] Submit in console before deadline; list team (Ivan only)
