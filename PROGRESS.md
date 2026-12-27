# Lovely Friendship Club — Live Test Progress

## OTP/auth rebuild — 2026-12-27

| Area                                   | Result                                                                                                                                                     |
| -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| OTP/auth unit and integration tests    | PASS — backend 31 tests, including registration, verification, resend, login gate, password reset link delivery, disposable email, and per-IP/send limits. |
| OTP component and browser flow         | PASS — 3 frontend tests and 4 Playwright sign-up runs at 390px/1280px in English/Hindi; no page console errors.                                            |
| Lint, type-check, build and formatting | PASS — all workspaces lint/build; Prettier check passes for changed auth/OTP modules.                                                                      |
| Live app/API readiness                 | PARTIAL — frontend and API health endpoint responded; API reports MongoDB disconnected.                                                                    |
| SMTP delivery                          | BLOCKED — no SMTP settings are present in `backend/.env`; the live registration endpoint correctly returns `EMAIL_NOT_CONFIGURED`.                         |
| Live database-backed registration      | BLOCKED — current `MONGODB_URI` still contains Atlas placeholders, so the API starts with database status disconnected.                                    |
| Broader legacy Playwright suite        | BLOCKED — database-dependent baseline scenarios cannot run against the disconnected database; OTP-specific browser flows pass.                             |

Manual steps: configure private SMTP values and a production-ready MongoDB URI in `backend/.env`; set a private `OTP_HMAC_SECRET` (the README includes a command that stores one without printing it). No real credentials or OTPs were displayed or committed.

## Status

| Area                            | Result                                                                                                                             |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Clean start and local database  | BLOCKED for this run — current Atlas URI placeholders; API and UI start, but database-backed endpoints are unavailable.            |
| Registration and account access | PASS in automated tests; live email delivery awaits SMTP configuration.                                                            |
| Supported member workflows      | PASS — previous Phase 1 baseline; not re-run as part of the OTP-only rebuild.                                                      |
| Public pages and language       | PASS — previous Phase 1 baseline; the new registration/verification screens also pass at mobile and desktop widths.                |
| Accessibility/readability       | PASS — previous Phase 1 baseline; OTP controls include accessible labels, focus handling, live status, and reduced-motion support. |
| Automated checks                | PASS — unit/integration/component tests, OTP-specific Playwright, lint, type-check, build and Prettier checks pass.                |
| Atlas and Phase 2 workflows     | BLOCKED — causes and manual steps are listed below and in `docs/LIVE_FIX_TASKS.md`.                                                |
| Local commit                    | PASS — OTP/auth implementation and documentation committed within this project folder.                                             |

## Start commands

Run from the `lovely-friendship-club` directory, with backend environment configured in the ignored `backend/.env` file. Open separate PowerShell terminals:

```powershell
npm run dev --workspace=backend
```

```powershell
npm run dev --workspace=frontend
```

```powershell
npm run dev --workspace=admin
```

Ports: API `5000`, customer app `5173`, admin `5174`.

Verification commands:

```powershell
npm test
npm run lint
npm run build
npm run e2e -- e2e/otp.spec.ts
```

Run the Playwright suites separately with a fresh API process between them because the API's in-memory authentication rate limiter is shared by all tests in one process. Screenshots and JSON output are saved under `docs/test-results/`.

## Environment variable names

`NODE_ENV`, `PORT`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OTP_HMAC_SECRET`, `EMAIL_DEV_FALLBACK`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `CLIENT_URL`, `ADMIN_URL`, `CORS_ALLOWED_ORIGINS`, `COOKIE_DOMAIN`, `SUPPORT_WHATSAPP`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `VITE_API_URL`.

## Blocked / manual steps

- Atlas connectivity and IP allowlisting require a real `MONGODB_URI` and Atlas Network Access configuration. Local MongoDB was used instead; no credentials or connection strings are included here.
- Onboarding, chat, payment/meeting coordination, role-specific admin operations, payment approval/rejection, refunds and CSV export are not implemented in this Phase 1 app; see `docs/LIVE_FIX_TASKS.md`.
- SMTP values and the production database URI must be configured in the ignored `backend/.env`; do not copy them into documentation or source control.

## Local results

- Previous Phase 1 test totals below are retained as historical baseline. Current OTP rebuild totals are in the dated section above.
- The full legacy `npm run e2e` suite was attempted; database-dependent scenarios were blocked because the configured MongoDB URI is a placeholder. The OTP-specific four browser runs passed.
- Lint and build: all three workspaces passed.
- Browser/accessibility suite: 5 passed, 1 intentionally skipped (stateful auth is run once), at mobile and desktop projects.
- Multi-member social suite: 1 passed at desktop width; the test requests deletion for each fictional member account it creates.

## Commit

Local commits are recorded in this app folder's Git history.
