# Lovely Friendship Club — Live Test Progress

## Status

| Area | Result |
| --- | --- |
| Clean start and local database | PASS — API status returned HTTP 200 with database connected; customer and admin proxies responded. |
| Registration and account access | PASS — browser registration, OTP verification, mobile login, refresh after reload, logout, forgot-password and password reset passed. |
| Supported member workflows | PASS — profile save, photo upload, support ticket, account deletion, friend-request send/accept/reject, notifications, report and block passed. |
| Public pages and language | PASS — public routes, navigation, footer links and English/Hindi home content passed at 390px and 1280px. |
| Accessibility/readability | PASS — serious/critical axe checks passed; responsive screenshots and body text sizing verified at both widths. |
| Automated checks | PASS — `npm test`, `npm run lint`, `npm run build`, and separate Playwright app/social suites passed. |
| Atlas and Phase 2 workflows | BLOCKED — causes and manual steps are listed below and in `docs/LIVE_FIX_TASKS.md`. |
| Local commit | PASS — changes are committed inside this app folder. |

No tested, implemented workflow remains failing. Live registration used randomly generated fictional identities and local MongoDB database `lovely_friendship_Club`; Atlas was not used.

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
npm run e2e -- e2e/app.spec.ts
npm run e2e -- e2e/social.spec.ts --project=desktop
```

Run the Playwright suites separately with a fresh API process between them because the API's in-memory authentication rate limiter is shared by all tests in one process. Screenshots and JSON output are saved under `docs/test-results/`.

## Environment variable names

`NODE_ENV`, `PORT`, `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`, `ADMIN_URL`, `CORS_ALLOWED_ORIGINS`, `COOKIE_DOMAIN`, `OTP_PROVIDER`, `SUPPORT_WHATSAPP`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `VITE_API_URL`.

## Blocked / manual steps

- Atlas connectivity and IP allowlisting require a real `MONGODB_URI` and Atlas Network Access configuration. Local MongoDB was used instead; no credentials or connection strings are included here.
- Onboarding, chat, payment/meeting coordination, role-specific admin operations, payment approval/rejection, refunds and CSV export are not implemented in this Phase 1 app; see `docs/LIVE_FIX_TASKS.md`.
- Development OTPs appear in the local verification UI; they are not written to the backend terminal because OTPs are authentication credentials.

## Local results

- Unit tests: backend 9 passed; frontend 1 passed.
- Lint and build: all three workspaces passed.
- Browser/accessibility suite: 5 passed, 1 intentionally skipped (stateful auth is run once), at mobile and desktop projects.
- Multi-member social suite: 1 passed at desktop width; the test requests deletion for each fictional member account it creates.

## Commit

Local commits are recorded in this app folder's Git history.
