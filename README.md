# Lovely Friendship Club

An adult-only (18+) friendship and social networking membership application. It is designed around consent, privacy and moderated interactions. It contains **fictional development data only**.

## Quick start

```powershell
if (-not (Test-Path .\backend\.env)) { Copy-Item .\.env.example .\backend\.env }
npm install
npm run build
```

Set a private OTP HMAC key in `backend/.env` if one is not present. This PowerShell command generates and stores a key without printing it:

```powershell
if (-not (Select-String -Path .\backend\.env -Pattern '^OTP_HMAC_SECRET=.{32,}$' -Quiet)) {
  $key = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
  Add-Content -Path .\backend\.env -Value "OTP_HMAC_SECRET=$key"
  Remove-Variable key
}
```

Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` in the ignored `backend/.env` before registering a member. Registration is blocked with a clear error when SMTP is unavailable. `EMAIL_DEV_FALLBACK=true` is an explicit development-only option that prints OTPs to the backend terminal; it is disabled by default and never returns codes to the browser or API response.

Run `npm run seed` only after the MongoDB connection is configured.

Run services in separate terminals:

```powershell
Set-Location .\backend
npm install
npm run dev
```

```powershell
Set-Location .\frontend
npm install
npm run dev
```

The customer website starts at `http://localhost:5173`; the API is at `http://localhost:5000/api/v1`. Start MongoDB locally with `docker compose up mongo` or set an Atlas URI. The database name is `lovely_friendship_Club`.

## Security notes

- Access tokens are short lived; rotated refresh-token hashes live in secure HTTP-only cookies.
- State-changing endpoints require a double-submit CSRF token from `GET /api/v1/auth/csrf` (the website API client performs this automatically).
- Passwords use bcrypt. OTP challenges store only HMAC-SHA256 hashes, are compared timing-safely, expire after ten minutes, and are single-use with attempt lockout and resend limits.
- OTP delivery uses SMTP only. A member must verify their email before signing in; reset emails contain one-time password-setting links.
- OTP, auth credentials, and full email addresses are redacted from structured logs. Rate limits, Helmet, CORS allowlists, HPP and recursive NoSQL/XSS sanitisation are enabled.
- Startup validates the OTP HMAC key and SMTP configuration. Production refuses development OTP fallback and weak JWT secrets.

## Scripts

`npm run lint`, `npm run format:check`, `npm run test`, `npm run build`, `npm run seed`, `npm run e2e -- e2e/otp.spec.ts`

See [PROGRESS.md](PROGRESS.md) for phase status and required manual configuration.
