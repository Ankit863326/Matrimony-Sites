- [x] O1 Read the existing auth code and find why registration and login currently fail; fix it first. The old path hashed codes but never emailed them and exposed dev-only codes; login also allowed mobile-only verification, so email verification is now mandatory.
- [x] O2 Config and email service (SMTP, templates, dev fallback rules). Added startup SMTP/HMAC validation, bilingual templates, SMTP transport, and explicit development-only terminal fallback; backend type-check passes.
- [x] O3 OTP model, service, endpoints and rate limits with the exact rules above. Added HMAC-SHA256 challenges with TTL, atomic one-use/attempt updates, lockouts, resend throttling, and per-IP OTP limits.
- [x] O4 Registration and login rules (real email, disposable blocklist, MX check, unique email and mobile, normalised phone and date of birth). Added non-disposable MX validation, normalized mobile uniqueness, ISO date/adult validation, and email-only login verification.
- [x] O5 Frontend OTP screen and sign-up screens matching the preview, English and Hindi. Added accessible six-digit auto-submit input, countdowns/resend, wrong-code feedback, reset links, and bilingual registration/verification screens.
- [x] O6 Unit, integration, component and Playwright tests passing. Backend 35 tests, frontend 3 tests, and login/signup flows pass at 390px and 1280px.
- [x] O7 Lint, type-check and live check: start backend and frontend from lovely-friendship-club (stop old servers on ports 5173 and 5000 first), run a real registration with my SMTP settings if present, and fix every console error. API/UI return 200 and MongoDB is connected; SMTP settings are absent, so live email registration is skipped.
- [x] O8 Docs and local commit. Updated README, PROGRESS, .env.example and AUTH flow documentation; the implementation and checklist are included in the local commit.

## Blocked

- Live email signup/verification: SMTP is not configured, so real delivery cannot be exercised; the API clearly returns `EMAIL_NOT_CONFIGURED`. Automated registration/verification tests use a mocked mail transport.

## Manual steps

- Configure all SMTP variables in the ignored `backend/.env`, then rerun the start commands and `npm run e2e -- e2e/otp.spec.ts` to test real email delivery. Never put credentials in tracked files.
