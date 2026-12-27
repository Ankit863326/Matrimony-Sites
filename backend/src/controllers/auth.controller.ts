import type { Request, Response } from "express";
import { z } from "zod";
import { User } from "../models/index.js";
import { env } from "../config/env.js";
import { audit } from "../services/audit.service.js";
import { createAdminSession, createUserSession, findAdminWithSecrets, findUserWithSecrets, issueOtp, verifyOtp } from "../services/auth.service.js";
import { AppError, asyncHandler } from "../utils/http.js";
import { cookieOptions, hashSecret, makeCsrfToken, requireAdult, sha256, verifyRefreshToken, verifySecret } from "../utils/security.js";
import { normalizeIndianMobile, parseIsoDateOnly } from "../utils/auth-input.js";

const mobileInput = z.string().trim().superRefine((value, context) => {
  if (!normalizeIndianMobile(value)) context.addIssue({ code: "custom", message: "Enter a valid Indian mobile number with 10 digits starting from 6 to 9." });
}).transform((value) => normalizeIndianMobile(value) ?? value);
const isoDateInput = z.string().trim().transform((value, context) => {
  const date = parseIsoDateOnly(value);
  if (!date) {
    context.addIssue({ code: "custom", message: "Date of birth must be a valid ISO date (YYYY-MM-DD)." });
    return z.NEVER;
  }
  return date;
});
const registration = z.object({ fullName: z.string().trim().min(2).max(80), mobile: mobileInput, email: z.string().trim().email().max(254), password: z.string().min(12, "Password must be at least 12 characters.").max(128), dateOfBirth: isoDateInput, consent: z.literal(true) });
const login = z.object({ identity: z.string().trim().min(3).max(254), password: z.string().min(1).max(128) });
const otpInput = z.object({ identity: z.string().trim().min(3).max(254), code: z.string().regex(/^\d{6}$/) });

export const getCsrf = (_req: Request, res: Response): void => { const token = makeCsrfToken(); res.cookie("csrfToken", token, { httpOnly: false, secure: env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 8 * 60 * 60 * 1000 }); res.json({ csrfToken: token }); };

export const register = asyncHandler(async (req, res) => {
  const input = registration.parse(req.body); requireAdult(input.dateOfBirth);
  const existing = await User.exists({ $or: [{ email: input.email.toLowerCase() }, { mobile: input.mobile }] });
  if (existing) throw new AppError(409, "An account already exists with that email or mobile number.", "ACCOUNT_EXISTS");
  const user = await User.create({ fullName: input.fullName, email: input.email.toLowerCase(), mobile: input.mobile, passwordHash: await hashSecret(input.password), dateOfBirth: input.dateOfBirth, isAdultVerified: true, consentAcceptedAt: new Date() });
  const developmentOtp = await issueOtp(user, "VERIFY_ACCOUNT");
  await audit({ actorType: "USER", actor: user._id, action: "REGISTER", entityType: "User", entityId: user._id, ip: req.ip });
  res.status(201).json({ message: "Account created. Verify your email or mobile to continue.", user: { id: user.id, fullName: user.fullName, email: user.email }, ...(developmentOtp ? { developmentOtp } : {}) });
});

export const requestVerificationOtp = asyncHandler(async (req, res) => {
  const { identity } = z.object({ identity: z.string().trim().min(3).max(254) }).parse(req.body);
  const user = await findUserWithSecrets(identity); if (!user) throw new AppError(404, "No account was found for that email or mobile number.", "ACCOUNT_NOT_FOUND");
  const developmentOtp = await issueOtp(user, "VERIFY_ACCOUNT");
  res.json({ message: "If eligible, a verification code has been sent.", ...(developmentOtp ? { developmentOtp } : {}) });
});

export const verifyAccount = asyncHandler(async (req, res) => {
  const { identity, code } = otpInput.parse(req.body); const user = await findUserWithSecrets(identity);
  if (!user) throw new AppError(400, "OTP is invalid or has expired.", "OTP_INVALID");
  await verifyOtp(user, code, "VERIFY_ACCOUNT");
  if (normalizeIndianMobile(identity)) user.isMobileVerified = true;
  else user.isEmailVerified = true;
  await user.save();
  await audit({ actorType: "USER", actor: user._id, action: "VERIFY_ACCOUNT", entityType: "User", entityId: user._id, ip: req.ip });
  res.json({ message: "Your account is verified. You can now sign in." });
});

export const loginCustomer = asyncHandler(async (req, res) => {
  const { identity, password } = login.parse(req.body); const user = await findUserWithSecrets(identity);
  if (!user) throw new AppError(401, "Invalid sign-in details.", "LOGIN_FAILED");
  if (user.lockUntil && user.lockUntil > new Date()) throw new AppError(429, "Too many attempts. Please try again in 15 minutes.", "ACCOUNT_LOCKED");
  if (!(await verifySecret(password, user.passwordHash))) {
    user.loginAttempts = (user.loginAttempts || 0) + 1; if (user.loginAttempts >= 5) user.lockUntil = new Date(Date.now() + 15 * 60 * 1000); await user.save();
    throw new AppError(401, "Invalid sign-in details.", "LOGIN_FAILED");
  }
  if (user.status !== "ACTIVE") throw new AppError(403, "This account is unavailable.", "ACCOUNT_UNAVAILABLE");
  if (!user.isEmailVerified && !user.isMobileVerified) throw new AppError(403, "Verify your email or mobile number before signing in.", "ACCOUNT_UNVERIFIED");
  user.loginAttempts = 0; user.lockUntil = undefined;
  const session = await createUserSession(user, res);
  await audit({ actorType: "USER", actor: user._id, action: "LOGIN", entityType: "User", entityId: user._id, ip: req.ip });
  res.json({ ...session, user: { id: user.id, fullName: user.fullName, email: user.email } });
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken; if (!token) throw new AppError(401, "Refresh token missing.", "UNAUTHENTICATED");
  const payload = verifyRefreshToken(token);
  if (payload.actor !== "user") throw new AppError(403, "Use the staff refresh endpoint.", "FORBIDDEN");
  const user = await User.findById(payload.sub).select("+refreshTokens.tokenHash");
  if (!user || !user.refreshTokens?.some((item: any) => item.tokenHash === sha256(token) && item.expiresAt > new Date())) throw new AppError(401, "Refresh token is invalid.", "INVALID_TOKEN");
  user.refreshTokens = user.refreshTokens.filter((item: any) => item.tokenHash !== sha256(token));
  const session = await createUserSession(user, res); res.json(session);
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) { try { const payload = verifyRefreshToken(token); if (payload.actor === "user") { const user = await User.findById(payload.sub).select("+refreshTokens.tokenHash"); if (user) { user.refreshTokens = user.refreshTokens.filter((item: any) => item.tokenHash !== sha256(token)); await user.save(); } } } catch { /* expire cookie regardless */ } }
  res.clearCookie("refreshToken", cookieOptions); res.json({ message: "Signed out." });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { identity } = z.object({ identity: z.string().trim().min(3).max(254) }).parse(req.body); const user = await findUserWithSecrets(identity);
  const developmentOtp = user ? await issueOtp(user, "PASSWORD_RESET") : undefined;
  res.json({ message: "If an account matches, a reset code has been sent.", ...(developmentOtp ? { developmentOtp } : {}) });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { identity, code, password } = z.object({ identity: z.string().trim().min(3), code: z.string().regex(/^\d{6}$/), password: z.string().min(12).max(128) }).parse(req.body);
  const user = await findUserWithSecrets(identity); if (!user) throw new AppError(400, "Reset code is invalid or expired.", "OTP_INVALID");
  await verifyOtp(user, code, "PASSWORD_RESET"); user.passwordHash = await hashSecret(password); user.refreshTokens = []; user.loginAttempts = 0; user.lockUntil = undefined; await user.save();
  await audit({ actorType: "USER", actor: user._id, action: "RESET_PASSWORD", entityType: "User", entityId: user._id, ip: req.ip });
  res.json({ message: "Password updated. Please sign in." });
});

export const loginAdmin = asyncHandler(async (req, res) => {
  const { identity, password } = login.parse(req.body); const admin = await findAdminWithSecrets(identity);
  if (!admin || !admin.active || !(await verifySecret(password, admin.passwordHash))) throw new AppError(401, "Invalid staff sign-in details.", "LOGIN_FAILED");
  admin.lastLoginAt = new Date(); await admin.save(); const session = await createAdminSession(admin, res);
  await audit({ actorType: "ADMIN", actor: admin._id, action: "ADMIN_LOGIN", entityType: "Admin", entityId: admin._id, ip: req.ip });
  res.json({ ...session, admin: { id: admin.id, name: admin.name, role: admin.role } });
});
