import "dotenv/config";
import { z } from "zod";

const blankToUndefined = (value: unknown): unknown => (value === "" ? undefined : value);
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/lovely_friendship_Club"),
  JWT_ACCESS_SECRET: z.string().min(32).default("development-access-secret-change-me-000000000000"),
  JWT_REFRESH_SECRET: z.string().min(32).default("development-refresh-secret-change-me-0000000000"),
  OTP_HMAC_SECRET: z.preprocess(
    blankToUndefined,
    z.string().min(32, "OTP_HMAC_SECRET must be at least 32 characters."),
  ),
  EMAIL_DEV_FALLBACK: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SMTP_HOST: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  SMTP_PORT: z.preprocess(blankToUndefined, z.coerce.number().int().positive().optional()),
  SMTP_USER: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  SMTP_PASS: z.preprocess(blankToUndefined, z.string().min(1).optional()),
  EMAIL_FROM: z.preprocess(blankToUndefined, z.string().email().optional()),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  ADMIN_URL: z.string().url().default("http://localhost:5174"),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:5173,http://localhost:5174"),
  COOKIE_DOMAIN: z.preprocess(blankToUndefined, z.string().optional()),
  SUPPORT_WHATSAPP: z.string().url().default("https://wa.me/910000000000"),
  CLOUDINARY_CLOUD_NAME: z.preprocess(blankToUndefined, z.string().optional()),
  CLOUDINARY_API_KEY: z.preprocess(blankToUndefined, z.string().optional()),
  CLOUDINARY_API_SECRET: z.preprocess(blankToUndefined, z.string().optional()),
});

const result = schema.safeParse(process.env);
if (!result.success) {
  const invalid = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
  throw new Error(`Invalid environment configuration for: ${invalid.join(", ")}. Check backend/.env.`);
}

const smtpFields = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS", "EMAIL_FROM"] as const;
const configuredSmtpFields = smtpFields.filter((field) => result.data[field] !== undefined);
if (configuredSmtpFields.length !== 0 && configuredSmtpFields.length !== smtpFields.length) {
  const missing = smtpFields.filter((field) => result.data[field] === undefined);
  throw new Error(`Incomplete SMTP configuration. Set all of: ${missing.join(", ")}.`);
}
if (result.data.EMAIL_DEV_FALLBACK && result.data.NODE_ENV !== "development") {
  throw new Error("EMAIL_DEV_FALLBACK=true is only allowed when NODE_ENV=development.");
}

export const env = result.data;
export const isSmtpConfigured = configuredSmtpFields.length === smtpFields.length;
export const allowedOrigins = [
  ...new Set([
    env.CLIENT_URL,
    env.ADMIN_URL,
    ...env.CORS_ALLOWED_ORIGINS.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  ]),
];

export function assertProductionEnv(): void {
  if (env.NODE_ENV !== "production") return;
  if (env.JWT_ACCESS_SECRET.includes("change-me") || env.JWT_REFRESH_SECRET.includes("change-me")) {
    throw new Error("Production JWT secrets must be replaced");
  }
}
