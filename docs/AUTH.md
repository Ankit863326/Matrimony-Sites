# Authentication and email verification

## Registration and verification

```mermaid
sequenceDiagram
  actor Member
  participant Web as Customer web app
  participant API as Auth API
  participant Validation as Email and identity validation
  participant DB as MongoDB
  participant SMTP as SMTP server

  Member->>Web: Enter profile, email, mobile, DOB and password
  Web->>API: POST /auth/register
  API->>Validation: Validate syntax, disposable blocklist and MX
  Validation-->>API: Valid email; normalize mobile and check 18+
  API->>DB: Create unverified member (unique email/mobile indexes)
  API->>DB: Reserve send, invalidate old code and store HMAC challenge
  API->>SMTP: Send localized six-digit email code
  SMTP-->>Member: Verification email
  API-->>Web: Created; expiry and resend countdown (no OTP)
  Member->>Web: Enter the six-digit code
  Web->>API: POST /auth/verify
  API->>DB: Check lock, expiry and attempts
  API->>API: timingSafeEqual(HMAC(code), stored hash)
  API->>DB: Mark challenge used and email verified
  API-->>Web: Session token and onboarding destination
  API-->>Member: Localized welcome email
```

## OTP policy

- OTPs are six numeric digits generated with `crypto.randomInt`.
- The database stores HMAC-SHA256 hashes keyed by `OTP_HMAC_SECRET`, never plaintext codes. `OtpChallenge` records include `userId`, `purpose`, `expiresAt`, `attempts`, `usedAt`, and `createdAt`; a TTL index removes expired challenges.
- Purposes are `email_verify`, `password_reset`, and `login_2fa`. Issuing a code invalidates prior codes for the same user and purpose.
- Codes expire after 10 minutes and can be used once. Five incorrect attempts lock verification for that user for 15 minutes.
- Resends are limited to one per 60 seconds and five per user in a rolling hour. OTP routes also have a shared per-IP rate limit.
- Unknown and known addresses receive the same generic resend/reset response. Verification responses distinguish invalid, expired, attempts remaining, and locked states.

## Delivery and account rules

SMTP uses `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM`. Missing SMTP configuration blocks registration. The only exception is the explicit `NODE_ENV=development` plus `EMAIL_DEV_FALLBACK=true` opt-in, which writes a structured OTP line to the backend terminal; codes are never returned to the API client.

Verification, welcome, and password-reset messages have HTML and plain-text English and Hindi templates. Password reset messages contain a one-time set-password link; passwords are never sent by email. Staff invitation routes are not currently part of this application.

Registration normalizes supported Indian mobile forms to `+91XXXXXXXXXX`, requires an MX-backed non-disposable email, and accepts an ISO `YYYY-MM-DD` date from the API. The screen accepts `DD-MM-YYYY`; members must be at least 18. MongoDB unique indexes enforce one account per normalized email and mobile. Login requires `isEmailVerified`.

## Password reset and resend

```mermaid
sequenceDiagram
  actor Member
  participant Web as Customer web app
  participant API as Auth API
  participant DB as MongoDB
  participant SMTP as SMTP server

  Member->>Web: Request reset using email
  Web->>API: POST /auth/forgot-password
  API->>DB: Find eligible member and issue password_reset challenge
  API->>SMTP: Send one-time set-password link
  SMTP-->>Member: Reset email (same generic API response either way)
  Member->>Web: Open link and set new password
  Web->>API: POST /auth/reset-password
  API->>DB: Validate and consume code, replace password, revoke sessions
  API-->>Web: Password updated
```

## API response shape

Success responses contain a user-facing `message` and endpoint data. Errors use `{ "error": "…", "code": "…" }`; validation and OTP lockout errors may also include structured `details` such as `attemptsLeft` or `resendAvailableInSeconds`. OTPs, passwords, and reset tokens are never included in API responses or structured logs.
