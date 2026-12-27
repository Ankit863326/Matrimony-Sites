import type { Response } from "express";
import { Admin, User } from "../models/index.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/http.js";
import { cookieOptions, createOtp, hashSecret, refreshExpiry, sha256, signAccessToken, signRefreshToken, verifySecret } from "../utils/security.js";
import { normalizeIndianMobile } from "../utils/auth-input.js";

export async function issueOtp(user: any, purpose: "VERIFY_ACCOUNT" | "PASSWORD_RESET"): Promise<string | undefined> {
  const code = createOtp();
  user.otp = { hash: await hashSecret(code), purpose, expiresAt: new Date(Date.now() + 10 * 60 * 1000), attempts: 0 };
  await user.save();
  // Integrate a transactional SMS/e-mail provider here. Mock output is intentionally dev-only.
  return env.NODE_ENV === "production" ? undefined : code;
}

export async function verifyOtp(user: any, code: string, purpose: "VERIFY_ACCOUNT" | "PASSWORD_RESET"): Promise<void> {
  if (!user.otp?.hash || user.otp.purpose !== purpose || !user.otp.expiresAt || user.otp.expiresAt < new Date()) throw new AppError(400, "OTP is invalid or has expired.", "OTP_INVALID");
  if (user.otp.attempts >= 5) throw new AppError(429, "Too many OTP attempts. Request a new code.", "OTP_LOCKED");
  if (!(await verifySecret(code, user.otp.hash))) { user.otp.attempts += 1; await user.save(); throw new AppError(400, "OTP is invalid or has expired.", "OTP_INVALID"); }
  user.otp = undefined;
}

export async function createUserSession(user: any, res: Response): Promise<{ accessToken: string }> {
  const payload = { sub: user._id.toString(), actor: "user" as const };
  const refreshToken = signRefreshToken(payload);
  user.refreshTokens = (user.refreshTokens || []).filter((item: any) => item.expiresAt > new Date()).slice(-4);
  user.refreshTokens.push({ tokenHash: sha256(refreshToken), expiresAt: refreshExpiry() });
  await user.save();
  res.cookie("refreshToken", refreshToken, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
  return { accessToken: signAccessToken(payload) };
}

export async function createAdminSession(admin: any, res: Response): Promise<{ accessToken: string }> {
  const payload = { sub: admin._id.toString(), actor: "admin" as const, role: admin.role };
  const refreshToken = signRefreshToken(payload);
  res.cookie("refreshToken", refreshToken, { ...cookieOptions, maxAge: 30 * 24 * 60 * 60 * 1000 });
  return { accessToken: signAccessToken(payload) };
}

export async function findUserWithSecrets(identity: string): Promise<any> {
  const normalizedMobile = normalizeIndianMobile(identity);
  const normalizedIdentity = normalizedMobile ?? identity.trim().toLowerCase();
  return User.findOne({ $or: [{ email: normalizedIdentity }, { mobile: normalizedIdentity }] }).select("+passwordHash +otp.hash +loginAttempts +lockUntil +refreshTokens.tokenHash");
}
export async function findAdminWithSecrets(email: string): Promise<any> { return Admin.findOne({ email: email.toLowerCase() }).select("+passwordHash"); }
