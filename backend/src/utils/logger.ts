import pino from "pino";
import { env } from "../config/env.js";

export const logger = pino({
  level: env.NODE_ENV === "production" ? "info" : env.NODE_ENV === "test" ? "silent" : "debug",
  redact: {
    paths: [
      "*.email",
      "*.identity",
      "*.password",
      "*.passwordHash",
      "*.token",
      "*.accessToken",
      "*.idToken",
      "*.resetToken",
      "*.refreshToken",
      "*.authorization",
      "*.cookie",
      "*.otp",
      "*.code",
      "*.secret",
      "*.OTP_HMAC_SECRET",
      "*.SMTP_PASS",
      "req.url",
      "req.originalUrl",
      "req.query.email",
      "req.query.identity",
      "req.params.email",
      "req.params.identity",
      "req.headers",
      "res.headers.set-cookie",
    ],
    censor: "[REDACTED]",
  },
});
