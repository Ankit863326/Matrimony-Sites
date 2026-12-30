# Live Fix Tasks

Mode A: terminal and browser available.

- [x] F1 Clean start: API runs on port 5000; member pages and the protected admin route share the frontend on port 5173.
- [x] F2 Registration and account access: browser-tested Indian mobile registration, OTP verification, login, refresh after reload, logout, forgot-password and password reset; phone/DOB/password validation covered.
- [ ] F3 Function sweep: public navigation, member profile/photo/support/deletion, friendship requests, notifications, reporting and blocking passed at the covered viewports; the social test now requests deletion of every fictional account it creates. Missing Phase 2 and Atlas items remain listed under Blocked.
- [x] F4 Home page: added bilingual real-meetings/privacy content, dynamic coordination fee, required security statement and live member-profile previews with privacy-safe API filtering; no "100%" text in app source.
- [x] F5 Readability/accessibility: responsive page and panel screenshots, 16px mobile/17px desktop body checks, focus/tap-target styles and serious/critical axe checks passed at 390px and 1280px.
- [x] F6 Visual polish: consistent serif/sans typography, Lucide icons, clearer fictional-profile and safety copy, simplified effects and consistent controls/states.
- [x] F7 Automated checks: backend/frontend tests (9 + 1), all workspace lint/build checks and separated Playwright app/social suites passed.
- [x] F8 Report and local commit: status, commands, ports and environment variable names are documented; changes are committed locally.

## Blocked

- Atlas validation: no real Atlas connection string or configured allowlist was available. Local MongoDB using database `lovely_friendship_Club` connected successfully; never expose the URI.
- Onboarding workflow: no onboarding page or onboarding API route is present.
- Chat: conversation/message models exist, but no chat API routes or customer chat UI are present.
- Payments and meeting coordination: no payment request UI/API for Pay Now, WhatsApp/Telegram selection, UPI QR, UTR or proof upload; no admin approval/rejection, refunds or CSV export.
- Admin roles: the protected admin route retains the Phase 2 status screen and uses backend staff authentication. Moderation/payment controls and test staff credentials are not available.

## Manual steps

- Configure `MONGODB_URI` for Atlas, permit the test machine in Atlas Network Access, restart the API and verify `/api/v1/public/status`.
- Implement the missing onboarding, chat, payment/meeting and role-specific admin workflows before repeating the blocked sweep.
- Development OTPs are shown in the local UI for testing and are not printed to the backend terminal.
