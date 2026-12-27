import nodemailer from "nodemailer";
import { env, isSmtpConfigured } from "../config/env.js";
import type { OtpPurpose } from "../models/otp.js";
import { AppError } from "../utils/http.js";
import { logger } from "../utils/logger.js";
import { passwordResetEmail, verificationEmail, welcomeEmail, type EmailLanguage } from "./email-templates.js";

function requireSmtp(): void {
  if (!isSmtpConfigured) throw new AppError(503, "Email service is not configured.", "EMAIL_NOT_CONFIGURED");
}

function transporter() {
  requireSmtp();
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    requireTLS: env.NODE_ENV === "production",
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
}

async function send(to: string, template: { subject: string; html: string; text: string }): Promise<void> {
  requireSmtp();
  await transporter().sendMail({ from: env.EMAIL_FROM, to, ...template });
}

export async function sendVerificationEmail(to: string, code: string, language: EmailLanguage): Promise<void> {
  await send(to, verificationEmail(code, language));
}

export async function sendWelcomeEmail(to: string, language: EmailLanguage): Promise<void> {
  await send(to, welcomeEmail(language));
}

export async function sendPasswordResetEmail(to: string, code: string, language: EmailLanguage): Promise<void> {
  const link = new URL("/", env.CLIENT_URL);
  link.hash = `reset-password?identity=${encodeURIComponent(to)}&code=${encodeURIComponent(code)}`;
  await send(to, passwordResetEmail(link.toString(), language));
}

export async function deliverOtp(
  to: string,
  userId: string,
  purpose: OtpPurpose,
  code: string,
  language: EmailLanguage,
): Promise<void> {
  if (isSmtpConfigured) {
    if (purpose === "password_reset") return sendPasswordResetEmail(to, code, language);
    return sendVerificationEmail(to, code, language);
  }
  if (env.NODE_ENV === "development" && env.EMAIL_DEV_FALLBACK) {
    console.info(JSON.stringify({ event: "email.dev_fallback", userId, purpose, code }));
    return;
  }
  requireSmtp();
  logger.info({ event: "email.delivery_skipped", userId, purpose });
}
