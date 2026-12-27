import type { Request, Response } from "express";
import { z } from "zod";
import { User } from "../models/index.js";
import { OtpChallenge } from "../models/otp.js";
import { env } from "../config/env.js";
import { audit } from "../services/audit.service.js";
import {
  assertEmailDeliveryConfigured,
  createAdminSession,
  createUserSession,
  findAdminWithSecrets,
  findUserWithSecrets,
  updatePassword,
} from "../services/auth.service.js";
import { otpService } from "../services/otp.service.js";
import { sendWelcomeEmail } from "../services/email.service.js";
import { validateRegistrationEmail } from "../services/email-validation.service.js";
import { AppError, asyncHandler } from "../utils/http.js";
import {
  cookieOptions,
  hashSecret,
  makeCsrfToken,
  requireAdult,
  sha256,
  verifyRefreshToken,
  verifySecret,
} from "../utils/security.js";
import { normalizeIndianMobile, parseIsoDateOnly } from "../utils/auth-input.js";
import { logger } from "../utils/logger.js";

const emailInput = z
  .string()
  .trim()
  .email("Enter a valid email address.")
  .max(254)
  .transform((email) => email.toLowerCase());
const languageInput = z.enum(["en", "hi"]).default("en");
const mobileInput = z
  .string()
  .trim()
  .superRefine((value, context) => {
    if (!normalizeIndianMobile(value))
      context.addIssue({
        code: "custom",
        message: "Enter a valid Indian mobile number with 10 digits starting from 6 to 9.",
      });
  })
  .transform((value) => normalizeIndianMobile(value) ?? value);
const isoDateInput = z
  .string()
  .trim()
  .transform((value, context) => {
    const date = parseIsoDateOnly(value);
    if (!date) {
      context.addIssue({ code: "custom", message: "Date of birth must be a valid ISO date (YYYY-MM-DD)." });
      return z.NEVER;
    }
    return date;
  });
const registration = z.object({
  fullName: z.string().trim().min(2).max(80),
  mobile: mobileInput,
  email: emailInput,
  password: z.string().min(12, "Password must be at least 12 characters.").max(128),
  dateOfBirth: isoDateInput,
  consent: z.literal(true),
  language: languageInput,
});
const login = z.object({ identity: z.string().trim().min(3).max(254), password: z.string().min(1).max(128) });
const otpInput = z.object({ identity: emailInput, code: z.string().regex(/^\d{6}$/, "Enter the six-digit code.") });
const emailRequest = z.object({ identity: emailInput });

const genericVerificationMessage = "If an account matches, a verification email has been sent.";
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

function loginLockError(lockedUntil: Date, now: Date): AppError {
  const retryAfterSeconds = Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000));
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return new AppError(
    429,
    `Too many sign-in attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    "ACCOUNT_LOCKED",
    { retryAfterSeconds, lockedUntil: lockedUntil.toISOString() },
  );
}

export const getCsrf = (_req: Request, res: Response): void => {
  const token = makeCsrfToken();
  res.cookie("csrfToken", token, {
    httpOnly: false,
    secure: env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 8 * 60 * 60 * 1000,
  });
  res.json({ csrfToken: token });
};

export const register = asyncHandler(async (req, res) => {
  const input = registration.parse(req.body);
  assertEmailDeliveryConfigured(true);
  requireAdult(input.dateOfBirth);
  await validateRegistrationEmail(input.email);

  const existing = await User.exists({ $or: [{ email: input.email }, { mobile: input.mobile }] });
  if (existing)
    throw new AppError(409, "An account already exists with that email or mobile number.", "ACCOUNT_EXISTS");

  const user = await User.create({
    fullName: input.fullName,
    email: input.email,
    mobile: input.mobile,
    passwordHash: await hashSecret(input.password),
    dateOfBirth: input.dateOfBirth,
    isAdultVerified: true,
    preferredLanguage: input.language,
    consentAcceptedAt: new Date(),
  });

  try {
    await otpService.issue({ userId: user.id, email: user.email, purpose: "email_verify", language: input.language });
  } catch (error) {
    try {
      await Promise.all([user.deleteOne(), OtpChallenge.deleteMany({ userId: user._id })]);
    } catch {
      logger.error({ event: "auth.registration_cleanup_failed", userId: user.id });
    }
    throw error;
  }

  await audit({
    actorType: "USER",
    actor: user._id,
    action: "REGISTER",
    entityType: "User",
    entityId: user._id,
    ip: req.ip,
  });
  res.status(201).json({
    message: "Account created. Check your email for a verification code.",
    user: { id: user.id, fullName: user.fullName, email: user.email },
    expiresInSeconds: 600,
    resendAvailableInSeconds: 60,
  });
});

export const requestVerificationOtp = asyncHandler(async (req, res) => {
  const { identity } = emailRequest.parse(req.body);
  const user = await User.findOne({ email: identity });
  if (user && !user.isEmailVerified) {
    try {
      assertEmailDeliveryConfigured(true);
      await otpService.issue({
        userId: user.id,
        email: user.email,
        purpose: "email_verify",
        language: user.preferredLanguage,
      });
    } catch (error) {
      logger.warn({
        event: "auth.verification_resend_deferred",
        userId: user.id,
        errorCode: error instanceof AppError ? error.code : "UNKNOWN",
      });
    }
  }
  res.json({ message: genericVerificationMessage, resendAvailableInSeconds: 60 });
});

export const verifyAccount = asyncHandler(async (req, res) => {
  const { identity, code } = otpInput.parse(req.body);
  const user = await User.findOne({ email: identity }).select("+emailVerificationLockedUntil");
  if (!user) throw new AppError(400, "That code is invalid or has expired.", "OTP_INVALID");

  await otpService.verify(user.id, "email_verify", code);
  user.isEmailVerified = true;
  user.emailVerificationLockedUntil = undefined;
  const session = await createUserSession(user, res);
  await audit({
    actorType: "USER",
    actor: user._id,
    action: "VERIFY_ACCOUNT",
    entityType: "User",
    entityId: user._id,
    ip: req.ip,
  });

  void sendWelcomeEmail(user.email, user.preferredLanguage).catch(() => {
    logger.error({ event: "email.welcome_delivery_failed", userId: user.id });
  });
  res.json({
    ...session,
    message: "Your email is verified. Continue to onboarding.",
    next: "onboarding",
    user: { id: user.id, fullName: user.fullName, email: user.email },
  });
});

export const loginCustomer = asyncHandler(async (req, res) => {
  const { identity, password } = login.parse(req.body);
  const user = await findUserWithSecrets(identity);
  if (!user)
    throw new AppError(
      401,
      "No account was found for that email or mobile. Check your details or create an account.",
      "ACCOUNT_NOT_FOUND",
    );
  const now = new Date();
  if (user.lockUntil && user.lockUntil > now) throw loginLockError(user.lockUntil, now);
  if (!(await verifySecret(password, user.passwordHash))) {
    user.loginAttempts = (user.loginAttempts || 0) + 1;
    if (user.loginAttempts >= LOGIN_MAX_ATTEMPTS) {
      user.lockUntil = new Date(now.getTime() + LOGIN_LOCK_MS);
      await user.save();
      throw loginLockError(user.lockUntil, now);
    }
    await user.save();
    const attemptsLeft = LOGIN_MAX_ATTEMPTS - user.loginAttempts;
    throw new AppError(401, "Incorrect password. Check it and try again.", "PASSWORD_INCORRECT", { attemptsLeft });
  }
  if (user.status !== "ACTIVE") throw new AppError(403, "This account is unavailable.", "ACCOUNT_UNAVAILABLE");
  if (!user.isEmailVerified)
    throw new AppError(403, "Verify your email address before signing in.", "ACCOUNT_UNVERIFIED");
  user.loginAttempts = 0;
  user.lockUntil = undefined;
  const session = await createUserSession(user, res);
  await audit({
    actorType: "USER",
    actor: user._id,
    action: "LOGIN",
    entityType: "User",
    entityId: user._id,
    ip: req.ip,
  });
  res.json({ ...session, user: { id: user.id, fullName: user.fullName, email: user.email } });
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (!token) throw new AppError(401, "Refresh token missing.", "UNAUTHENTICATED");
  const payload = verifyRefreshToken(token);
  if (payload.actor !== "user") throw new AppError(403, "Use the staff refresh endpoint.", "FORBIDDEN");
  const user = await User.findById(payload.sub).select("+refreshTokens.tokenHash");
  const tokenHash = sha256(token);
  if (
    !user ||
    !user.refreshTokens.some((item) => item.tokenHash === tokenHash && item.expiresAt && item.expiresAt > new Date())
  ) {
    throw new AppError(401, "Refresh token is invalid.", "INVALID_TOKEN");
  }
  user.refreshTokens.splice(
    0,
    user.refreshTokens.length,
    ...user.refreshTokens.filter((item) => item.tokenHash !== tokenHash),
  );
  const session = await createUserSession(user, res);
  res.json(session);
});

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies?.refreshToken;
  if (token) {
    try {
      const payload = verifyRefreshToken(token);
      if (payload.actor === "user") {
        const user = await User.findById(payload.sub).select("+refreshTokens.tokenHash");
        if (user) {
          const tokenHash = sha256(token);
          user.refreshTokens.splice(
            0,
            user.refreshTokens.length,
            ...user.refreshTokens.filter((item) => item.tokenHash !== tokenHash),
          );
          await user.save();
        }
      }
    } catch {
      logger.info({ event: "auth.logout_with_invalid_session" });
    }
  }
  res.clearCookie("refreshToken", cookieOptions);
  res.json({ message: "Signed out." });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { identity } = emailRequest.parse(req.body);
  const user = await User.findOne({ email: identity });
  if (user && user.isEmailVerified) {
    try {
      assertEmailDeliveryConfigured(true);
      await otpService.issue({
        userId: user.id,
        email: user.email,
        purpose: "password_reset",
        language: user.preferredLanguage,
      });
    } catch (error) {
      logger.warn({
        event: "auth.password_reset_deferred",
        userId: user.id,
        errorCode: error instanceof AppError ? error.code : "UNKNOWN",
      });
    }
  }
  res.json({ message: "If an account matches, a password reset email has been sent." });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { identity, code, password } = z
    .object({
      identity: emailInput,
      code: z.string().regex(/^\d{6}$/),
      password: z.string().min(12).max(128),
    })
    .parse(req.body);
  const user = await findUserWithSecrets(identity);
  if (!user) throw new AppError(400, "Reset link is invalid or expired.", "OTP_INVALID");
  await otpService.verify(user.id, "password_reset", code);
  await updatePassword(user, password);
  await audit({
    actorType: "USER",
    actor: user._id,
    action: "RESET_PASSWORD",
    entityType: "User",
    entityId: user._id,
    ip: req.ip,
  });
  res.json({ message: "Password updated. Please sign in." });
});

export const loginAdmin = asyncHandler(async (req, res) => {
  const { identity, password } = login.parse(req.body);
  const admin = await findAdminWithSecrets(identity);
  if (!admin || !admin.active || !(await verifySecret(password, admin.passwordHash))) {
    throw new AppError(401, "Invalid staff sign-in details.", "LOGIN_FAILED");
  }
  admin.lastLoginAt = new Date();
  await admin.save();
  const session = await createAdminSession(admin, res);
  await audit({
    actorType: "ADMIN",
    actor: admin._id,
    action: "ADMIN_LOGIN",
    entityType: "Admin",
    entityId: admin._id,
    ip: req.ip,
  });
  res.json({ ...session, admin: { id: admin.id, name: admin.name, role: admin.role } });
});
