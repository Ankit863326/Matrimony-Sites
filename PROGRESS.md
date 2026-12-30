# Lovely Friendship Club — Live Test Progress

## Sign-in repair — 2026-12-27

| Area                    | Result                                                                                                                                                   |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Root cause              | Backend startup failed because `OTP_HMAC_SECRET` was absent; the configured MongoDB URI was an Atlas placeholder while local MongoDB was available.      |
| Local configuration     | Fixed only the ignored `backend/.env`: local MongoDB now connects and a private HMAC secret was generated without displaying or tracking its value.      |
| Login behavior          | Distinct account/password errors, visible email-verification resend flow, immediate lock after five bad passwords, and `/me` validation before redirect. |
| Backend tests           | PASS — 35 tests, including email/mobile login, wrong password, unverified user, lockout, refresh and logout.                                             |
| Browser tests           | PASS — 8 login-flow runs at 390px/1280px, including signup/verification UI, live API login, `/me`, sign-out and cookie clearing.                         |
| Live service status     | PASS — frontend and API return HTTP 200; `/api/v1/public/status` reports MongoDB connected.                                                              |
| Live email registration | BLOCKED — SMTP is not configured; registration correctly returns `EMAIL_NOT_CONFIGURED` rather than silently succeeding.                                 |
| Lint/build/format       | PASS — all workspaces lint and build; Prettier checks pass.                                                                                              |

## OTP/auth rebuild — 2026-12-27

| Area                                   | Result                                                                                                                                           |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| OTP/auth unit and integration tests    | PASS — backend 35 tests, including registration, verification, email/mobile login, lockout, refresh/logout, reset delivery and disposable email. |
| OTP component and browser flow         | PASS — 3 frontend tests; OTP and login Playwright flows cover 390px/1280px.                                                                      |
| Lint, type-check, build and formatting | PASS — all workspaces lint/build; Prettier check passes for changed auth/OTP modules.                                                            |
| Live app/API readiness                 | PASS — frontend and API respond; local MongoDB is connected.                                                                                     |
| SMTP delivery                          | BLOCKED — no SMTP settings are present in `backend/.env`; the live registration endpoint correctly returns `EMAIL_NOT_CONFIGURED`.               |
| Live email-backed registration         | BLOCKED — SMTP is not configured, so no live verification email can be sent.                                                                     |

Manual steps: configure private SMTP values in the ignored `backend/.env` before testing real email registration. No real credentials, OTPs, or generated HMAC secrets were displayed or committed.

## Status

| Area                            | Result                                                                                                                              |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Clean start and local database  | PASS — API and UI start; local MongoDB reports connected.                                                                           |
| Registration and account access | PASS in integration/browser tests; live verification email delivery awaits SMTP configuration.                                      |
| Supported member workflows      | PASS — previous Phase 1 baseline; not re-run as part of the OTP-only rebuild.                                                       |
| Public pages and language       | PASS — previous Phase 1 baseline; the new registration/verification screens also pass at mobile and desktop widths.                 |
| Accessibility/readability       | PASS — previous Phase 1 baseline; OTP controls include accessible labels, focus handling, live status, and reduced-motion support.  |
| Automated checks                | PASS — unit/integration/component tests, login/OTP Playwright, lint, type-check, build and Prettier checks pass.                    |
| Production Atlas and Phase 2    | BLOCKED — configure the intended private Atlas URI/network access for production; Phase 2 notes remain in `docs/LIVE_FIX_TASKS.md`. |
| Local commit                    | PASS — OTP/auth and login repair are included in the local project commit.                                                          |

## Start commands

Open separate PowerShell terminals. These commands use the ignored `backend/.env` configuration:

```powershell
Set-Location 'C:\Users\amits\OneDrive\Documents\Desktop\matrimony-project\lovely-friendship-club'
npm run dev --workspace=backend
```

```powershell
Set-Location 'C:\Users\amits\OneDrive\Documents\Desktop\matrimony-project\lovely-friendship-club'
npm run dev --workspace=frontend
```

The member experience and admin route run together at `http://localhost:5173` (`#admin`); the API runs on port `5000`.
The legacy `admin/` directory is retained outside the active workspaces; the integrated route is served by `frontend/`.
The homepage shows live directory profiles; API filtering excludes hidden/inactive, self, and blocked profiles and applies city/activity privacy. Successful profile saves return members to the homepage.

Verification commands:

```powershell
npm test
npm run lint
npm run build
npm run e2e -- e2e/login.spec.ts
npm run e2e -- e2e/otp.spec.ts
```

Run the Playwright suites separately with a fresh API process between them because the API's in-memory authentication rate limiter is shared by all tests in one process. Screenshots and JSON output are saved under `docs/test-results/`.

## Environment variable names

`NODE_ENV`, `PORT`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OTP_HMAC_SECRET`, `EMAIL_DEV_FALLBACK`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`, `CLIENT_URL`, `CORS_ALLOWED_ORIGINS`, `COOKIE_DOMAIN`, `SUPPORT_WHATSAPP`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `VITE_API_URL`.

## Blocked / manual steps

- SMTP values must be configured in the ignored `backend/.env` before real signup verification emails can be sent. The local MongoDB URI and generated HMAC key are private and not included here.
- Production Atlas connectivity and IP allowlisting require the intended private `MONGODB_URI` and Atlas Network Access configuration.
- Onboarding, chat, payment/meeting coordination, role-specific admin operations, payment approval/rejection, refunds and CSV export are not implemented in this Phase 1 app; see `docs/LIVE_FIX_TASKS.md`.
- SMTP values and the production database URI must be configured in the ignored `backend/.env`; do not copy them into documentation or source control.

## Local results

- Previous Phase 1 browser results below are retained as historical baseline. Current OTP/login results are in the dated sections above.
- Live login/logout uses a temporary verified test account that the browser test removes afterward; generated credentials and tokens are never attached to test output.
- Lint and build: all three workspaces passed.
- Browser/accessibility suite: 5 passed, 1 intentionally skipped (stateful auth is run once), at mobile and desktop projects.
- Multi-member social suite: 1 passed at desktop width; the test requests deletion for each fictional member account it creates.

## Commit

Local commits are recorded in this app folder's Git history.
