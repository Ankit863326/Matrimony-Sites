# Lovely Friendship Club

An adult-only (18+) friendship and social networking membership application. It is designed around consent, privacy and moderated interactions. It contains **fictional development data only**.

## Quick start

```powershell
if (-not (Test-Path .\backend\.env)) { Copy-Item .\.env.example .\backend\.env }
npm install
npm run build
```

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

The customer website starts at `http://localhost:5173`; the API is at `http://localhost:5000/api/v1`. Start MongoDB locally with `docker compose up mongo` or set an Atlas URI. The database name is `lovely_friendship_Club`. `OTP_PROVIDER=mock` works only outside production and returns the testing OTP in the API response.

## Security notes

- Access tokens are short lived; rotated refresh-token hashes live in secure HTTP-only cookies.
- State-changing endpoints require a double-submit CSRF token from `GET /api/v1/auth/csrf` (the website API client performs this automatically).
- Passwords and OTPs are hashed. Rate limits, account lockout, Helmet, CORS allowlists, HPP and recursive NoSQL/XSS sanitisation are enabled.
- Production starts fail if JWT secrets are weak or mock OTP is selected.

## Scripts

`npm run lint`, `npm run test`, `npm run build`, `npm run seed`

See [PROGRESS.md](PROGRESS.md) for phase status and required manual configuration.
