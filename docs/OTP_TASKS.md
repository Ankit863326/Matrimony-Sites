- [x] O1 Read the existing auth code and find why registration and login currently fail; fix it first. The old path hashed codes but never emailed them and exposed dev-only codes; login also allowed mobile-only verification, so email verification is now mandatory.
- [x] O2 Config and email service (SMTP, templates, dev fallback rules). Added startup SMTP/HMAC validation, bilingual templates, SMTP transport, and explicit development-only terminal fallback; backend type-check passes.
- [x] O3 OTP model, service, endpoints and rate limits with the exact rules above. Added HMAC-SHA256 challenges with TTL, atomic one-use/attempt updates, lockouts, resend throttling, and per-IP OTP limits.
- [x] O4 Registration and login rules (real email, disposable blocklist, MX check, unique email and mobile, normalised phone and date of birth). Added non-disposable MX validation, normalized mobile uniqueness, ISO date/adult validation, and email-only login verification.
- [x] O5 Frontend OTP screen and sign-up screens matching the preview, English and Hindi. Added accessible six-digit auto-submit input, countdowns/resend, wrong-code feedback, reset links, and bilingual registration/verification screens.
- [x] O6 Unit, integration, component and Playwright tests passing. Backend 31 tests, frontend 3 tests, and all 4 mobile/desktop English/Hindi Playwright sign-up runs pass.
- [ ] O7 Lint, type-check and live check: start backend and frontend from lovely-friendship-club (stop old servers on ports 5173 and 5000 first), run a real registration with my SMTP settings if present, and fix every console error.
- [x] O8 Docs and local commit. Updated README, PROGRESS, .env.example and AUTH flow documentation; the implementation and checklist are included in the local commit.

## Blocked

- O7: The frontend and API responded locally, but the API reports MongoDB disconnected; SMTP is not configured, so a real database-backed registration/email delivery cannot run. The broader legacy Playwright suite also requires those services. OTP-specific Playwright flows passed at both viewport sizes and in both languages; no OTP-flow console errors were observed. The final readiness retry confirmed the same missing external configuration.

## Manual steps

- Configure a valid `MONGODB_URI` and all SMTP variables in the ignored `backend/.env`, then rerun `npm run dev --workspace=backend`, `npm run dev --workspace=frontend`, and `npm run e2e -- e2e/otp.spec.ts` from this project folder. Never put credentials in tracked files.
