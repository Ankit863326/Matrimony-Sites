# Sign-in diagnosis

## Cause

The backend did not start from the project's normal PowerShell command. Its startup validation stopped the process because `OTP_HMAC_SECRET` was missing from the ignored `backend/.env`. The configured MongoDB URI also contained Atlas placeholders even though the local MongoDB service was running. With no API process, the sign-in page could load but could not reach its authentication endpoints.

After repairing the private local configuration, the API connected to local MongoDB and the public status endpoint reported the database connected. The local database contains verified accounts. A diagnostic sign-in with a deliberately nonexistent test identity then returned the old generic `LOGIN_FAILED` response; this was expected for that identity but made a real account-not-found error indistinguishable from a wrong password.

## Reproduction record

Environment: Node `v24.21.0`; ports `5173`, `5174`, and `5000` were cleared before starting the target project.

Before the configuration repair:

- Backend startup stopped with `Invalid environment configuration for: OTP_HMAC_SECRET. Check backend/.env.`
- `GET http://localhost:5000/api/v1/public/status` could not connect because the backend process was not listening.
- No login request could reach the backend while it was stopped.

After the local configuration repair, the browser submitted the sign-in form and displayed the API error:

```text
POST /api/v1/auth/login
Request: {"identity":"login-diagnostic@example.test","password":"[redacted]"}
Status: 401
Response: {"error":"Invalid sign-in details.","code":"LOGIN_FAILED"}
Browser alert: "Invalid sign-in details."
```

The HTTP request used the frontend's `/api/v1` base and Vite's `/api` proxy to port 5000. The request was sent with the CSRF token and cookies. The corresponding backend request log, with the URL and headers redacted, was:

```json
{
  "level": 30,
  "req": { "method": "POST", "url": "[REDACTED]" },
  "res": { "statusCode": 401 },
  "responseTime": 36,
  "msg": "request completed"
}
```

The diagnostic identity and password above are not real account credentials. No member email, password, OTP, token, MongoDB URI, or generated HMAC secret is recorded here.

## Post-fix live reproduction

After the login error handling was fixed and the stale backend process was stopped, the local status endpoint returned:

```text
GET /api/v1/public/status
Status: 200
database.connected: true
```

A direct PowerShell HTTP call first fetched the CSRF token, then posted to the backend login route with its CSRF cookie and header:

```text
POST /api/v1/auth/login
Request: {"identity":"login-diagnostic@example.test","password":"[redacted]"}
Status: 401
Response: {"error":"No account was found for that email or mobile. Check your details or create an account.","code":"ACCOUNT_NOT_FOUND"}
```

Its sanitized backend log line was:

```json
{
  "level": 30,
  "req": { "id": 5, "method": "POST", "url": "[REDACTED]" },
  "res": { "statusCode": 401 },
  "responseTime": 6,
  "msg": "request completed"
}
```

The browser independently submitted the same deliberately nonexistent test identity. Its request and visible response were:

```text
POST /api/v1/auth/login
Request: {"identity":"login-diagnostic@example.test","password":"[redacted]"}
Status: 401
Response: {"error":"No account was found for that email or mobile. Check your details or create an account.","code":"ACCOUNT_NOT_FOUND"}
Browser alert: "No account was found for that email or mobile. Check your details or create an account."
```

The corresponding sanitized browser-request backend log line was:

```json
{
  "level": 30,
  "req": { "id": 2, "method": "POST", "url": "[REDACTED]" },
  "res": { "statusCode": 401 },
  "responseTime": 44,
  "msg": "request completed"
}
```

The `401` is expected for the non-existent diagnostic identity and confirms the route reaches the API and gives the member a specific, visible error. A separate Playwright test created a temporary verified account and used the live API to sign in, load `/api/v1/me`, and sign out; the test removes its account afterward. The browser login suite passed all 8 runs at 390px and 1280px. Passwords and tokens were not printed or saved.

## Fixes and verification

- Replaced the placeholder MongoDB URI in the ignored local `backend/.env` with the running local MongoDB service and generated a private OTP HMAC secret there. Neither value is tracked or printed.
- Kept the startup validation strict: production and development still require a configured OTP HMAC secret.
- Made missing accounts and incorrect passwords return distinct, readable messages; the fifth incorrect password now immediately locks the account for 15 minutes and reports the remaining time.
- Added a resend-and-verify path when a member with a valid password has not verified their email.
- The login UI now validates the returned access token with `GET /api/v1/me` before redirecting. API/CSRF network failures show an explicit service-unavailable message.
- Confirmed the frontend and API return HTTP 200 and the API reports the local MongoDB connection as healthy. Backend tests cover registration, email verification, email/mobile login, wrong password, unverified accounts, lockout, refresh, and logout. Playwright login/signup tests passed at both requested viewport sizes.

## Manual steps

- Real registration and delivery of verification emails require SMTP values in the ignored `backend/.env` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`). SMTP is not currently configured. Until it is, registration correctly returns `EMAIL_NOT_CONFIGURED`; no live verification email can be sent.
- If this machine should use Atlas instead of local MongoDB, set a valid private `MONGODB_URI` and ensure Atlas network access permits this machine. Do not paste the URI into source control, logs, or this report.
- From PowerShell, start the API and customer app in separate terminals:

```powershell
Set-Location 'C:\Users\amits\OneDrive\Documents\Desktop\matrimony-project\lovely-friendship-club'
npm run dev --workspace=backend
```

```powershell
Set-Location 'C:\Users\amits\OneDrive\Documents\Desktop\matrimony-project\lovely-friendship-club'
npm run dev --workspace=frontend
```
