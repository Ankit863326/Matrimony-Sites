import type { Response } from "express";
import { Admin, User, type AdminDocument, type UserDocument } from "../models/index.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/http.js";
import {
  cookieOptions,
  hashSecret,
  refreshExpiry,
  sha256,
  signAccessToken,
  signRefreshToken,
} from "../utils/security.js";
import { normalizeIndianMobile } from "../utils/auth-input.js";

type UserAccount = UserDocument;
type AdminAccount = AdminDocument;

export async function createUserSession(user: UserAccount, res: Response): Promise<{ accessToken: string }> {
  const payload = { sub: user._id.toString(), actor: "user" as const };
  const refreshToken = signRefreshToken(payload);
  const now = new Date();
  const activeTokens = user.refreshTokens.filter((item) => item.expiresAt && item.expiresAt > now).slice(-4);
  user.refreshTokens.splice(0, user.refreshTokens.length, ...activeTokens);
  user.refreshTokens.push({ tokenHash: sha256(refreshToken), expiresAt: refreshExpiry() });
  await user.save();
  res.cookie("refreshToken", refreshToken, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
  return { accessToken: signAccessToken(payload) };
}

export async function createAdminSession(admin: AdminAccount, res: Response): Promise<{ accessToken: string }> {
  const payload = { sub: admin._id.toString(), actor: "admin" as const, role: admin.role };
  const refreshToken = signRefreshToken(payload);
  res.cookie("refreshToken", refreshToken, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
  return { accessToken: signAccessToken(payload) };
}

export async function findUserWithSecrets(identity: string): Promise<UserAccount | null> {
  const normalizedMobile = normalizeIndianMobile(identity);
  const normalizedIdentity = normalizedMobile ?? identity.trim().toLowerCase();
  return User.findOne({ $or: [{ email: normalizedIdentity }, { mobile: normalizedIdentity }] }).select(
    "+passwordHash +loginAttempts +lockUntil +refreshTokens.tokenHash +emailVerificationLockedUntil",
  );
}

export async function findAdminWithSecrets(email: string): Promise<AdminAccount | null> {
  return Admin.findOne({ email: email.toLowerCase() }).select("+passwordHash");
}

export async function updatePassword(user: UserAccount, password: string): Promise<void> {
  user.passwordHash = await hashSecret(password);
  user.refreshTokens.splice(0, user.refreshTokens.length);
  user.loginAttempts = 0;
  user.lockUntil = undefined;
  await user.save();
}

export function assertEmailDeliveryConfigured(allowDevelopmentFallback: boolean): void {
  if (env.SMTP_HOST && env.SMTP_PORT && env.SMTP_USER && env.SMTP_PASS && env.EMAIL_FROM) return;
  if (env.NODE_ENV === "development" && allowDevelopmentFallback && env.EMAIL_DEV_FALLBACK) return;
  throw new AppError(503, "Email service is not configured.", "EMAIL_NOT_CONFIGURED");
}
