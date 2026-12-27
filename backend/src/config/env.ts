import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1).default("mongodb://127.0.0.1:27017/lovely_friendship_Club"),
  JWT_ACCESS_SECRET: z.string().min(32).default("development-access-secret-change-me-000000000000"),
  JWT_REFRESH_SECRET: z.string().min(32).default("development-refresh-secret-change-me-0000000000"),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  ADMIN_URL: z.string().url().default("http://localhost:5174"),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:5173,http://localhost:5174"),
  COOKIE_DOMAIN: z.string().optional(),
  OTP_PROVIDER: z.string().default("mock"),
  SUPPORT_WHATSAPP: z.string().url().default("https://wa.me/910000000000"),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
});

export const env = schema.parse(process.env);
export const allowedOrigins = [...new Set([
  env.CLIENT_URL,
  env.ADMIN_URL,
  ...env.CORS_ALLOWED_ORIGINS.split(",").map((origin) => origin.trim()).filter(Boolean),
])];

export function assertProductionEnv(): void {
  if (env.NODE_ENV !== "production") return;
  if (env.OTP_PROVIDER === "mock") throw new Error("OTP_PROVIDER=mock is forbidden in production");
  if (env.JWT_ACCESS_SECRET.includes("change-me") || env.JWT_REFRESH_SECRET.includes("change-me")) {
    throw new Error("Production JWT secrets must be replaced");
  }
}
