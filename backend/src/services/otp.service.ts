import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import { env } from "../config/env.js";
import { type OtpPurpose } from "../models/otp.js";
import { otpRepository, type OtpRecord, type SendLimit } from "../repositories/otp.repository.js";
import { userRepository } from "../repositories/user.repository.js";
import { AppError } from "../utils/http.js";
import { logger } from "../utils/logger.js";
import { deliverOtp } from "./email.service.js";
import type { EmailLanguage } from "./email-templates.js";

export const OTP_EXPIRY_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_LOCK_MS = 15 * 60 * 1000;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_HOURLY_SEND_LIMIT = 5;

type OtpRepository = {
  reserveSend(userId: string, now: Date): Promise<SendLimit>;
  rollbackSend(userId: string, reservationId: string): Promise<void>;
  invalidateOlder(userId: string, purpose: OtpPurpose, now: Date, exceptChallengeId: string): Promise<void>;
  create(input: Omit<OtpRecord, "id" | "createdAt" | "attempts" | "usedAt">): Promise<OtpRecord>;
  cancel(challengeId: string, now: Date): Promise<void>;
  findActive(userId: string, purpose: OtpPurpose, now: Date): Promise<OtpRecord | null>;
  findLatestExpired(userId: string, purpose: OtpPurpose, now: Date): Promise<OtpRecord | null>;
  recordWrongAttempt(challengeId: string, now: Date, maxAttempts: number): Promise<number | null>;
  markUsed(challengeId: string, now: Date, maxAttempts: number): Promise<boolean>;
};
type OtpUser = { emailVerificationLockedUntil?: Date | null };
type OtpUserRepository = {
  findById(userId: string): Promise<OtpUser | null>;
  setEmailVerificationLock(userId: string, lockedUntil: Date): Promise<void>;
};

export type OtpDependencies = {
  repository: OtpRepository;
  users: OtpUserRepository;
  deliver: typeof deliverOtp;
  now: () => Date;
  generateCode: () => string;
  secret: string;
};

function digest(code: string, userId: string, purpose: OtpPurpose, secret: string): Buffer {
  return createHmac("sha256", secret).update(`${userId}:${purpose}:${code}`).digest();
}

function matchesCode(code: string, record: OtpRecord, secret: string): boolean {
  const storedHash = Buffer.from(record.codeHash, "hex");
  const candidateHash = digest(code, record.userId, record.purpose, secret);
  return storedHash.length === candidateHash.length && timingSafeEqual(storedHash, candidateHash);
}

function lockMessage(lockedUntil: Date, now: Date): string {
  const minutes = Math.max(1, Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000));
  return `Verification is locked. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

export class OtpService {
  constructor(private readonly dependencies: OtpDependencies) {}

  async issue(input: {
    userId: string;
    email: string;
    purpose: OtpPurpose;
    language: EmailLanguage;
  }): Promise<{ expiresAt: Date; resendAvailableInSeconds: number }> {
    const now = this.dependencies.now();
    const send = await this.dependencies.repository.reserveSend(input.userId, now);
    if (!send.allowed || !send.reservation) {
      throw new AppError(429, `A new code will be available in ${send.retryAfterSeconds} seconds.`, "OTP_SEND_LIMIT", {
        resendAvailableInSeconds: send.retryAfterSeconds,
      });
    }

    const code = this.dependencies.generateCode();
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MS);
    let challenge: OtpRecord;
    try {
      challenge = await this.dependencies.repository.create({
        userId: input.userId,
        purpose: input.purpose,
        codeHash: digest(code, input.userId, input.purpose, this.dependencies.secret).toString("hex"),
        expiresAt,
      });
    } catch (error) {
      await this.dependencies.repository.rollbackSend(input.userId, send.reservation.id);
      throw error;
    }

    try {
      await this.dependencies.deliver(input.email, input.userId, input.purpose, code, input.language);
    } catch (error) {
      await this.dependencies.repository.cancel(challenge.id, now);
      await this.dependencies.repository.rollbackSend(input.userId, send.reservation.id);
      if (error instanceof AppError && error.code === "EMAIL_NOT_CONFIGURED") throw error;
      const errorName =
        typeof error === "object" && error !== null && "name" in error ? String(error.name) : "UnknownError";
      const errorCode = typeof error === "object" && error !== null && "code" in error ? String(error.code) : undefined;
      logger.error({
        event: "email.otp_delivery_failed",
        userId: input.userId,
        purpose: input.purpose,
        errorName,
        errorCode,
      });
      throw new AppError(503, "We could not send your email. Please try again shortly.", "EMAIL_DELIVERY_FAILED");
    }

    try {
      await this.dependencies.repository.invalidateOlder(input.userId, input.purpose, now, challenge.id);
    } catch (error) {
      await this.dependencies.repository.cancel(challenge.id, now);
      await this.dependencies.repository.rollbackSend(input.userId, send.reservation.id);
      throw error;
    }

    return { expiresAt, resendAvailableInSeconds: OTP_RESEND_COOLDOWN_SECONDS };
  }

  async verify(userId: string, purpose: OtpPurpose, code: string): Promise<void> {
    const now = this.dependencies.now();
    const user = await this.dependencies.users.findById(userId);
    if (!user) throw new AppError(400, "That code is invalid or has expired.", "OTP_INVALID");
    const lockedUntil = user.emailVerificationLockedUntil;
    if (lockedUntil && lockedUntil > now) throw new AppError(429, lockMessage(lockedUntil, now), "OTP_LOCKED");

    const challenge = await this.dependencies.repository.findActive(userId, purpose, now);
    if (!challenge) {
      const expired = await this.dependencies.repository.findLatestExpired(userId, purpose, now);
      if (expired) throw new AppError(400, "That code has expired. Request a new one.", "OTP_EXPIRED");
      throw new AppError(400, "That code is invalid or has expired.", "OTP_INVALID");
    }

    if (!matchesCode(code, challenge, this.dependencies.secret)) {
      const attempts = await this.dependencies.repository.recordWrongAttempt(challenge.id, now, OTP_MAX_ATTEMPTS);
      if (attempts === null) throw new AppError(400, "That code is invalid or has expired.", "OTP_INVALID");
      if (attempts >= OTP_MAX_ATTEMPTS) {
        const lockUntil = new Date(now.getTime() + OTP_LOCK_MS);
        await this.dependencies.users.setEmailVerificationLock(userId, lockUntil);
        throw new AppError(429, lockMessage(lockUntil, now), "OTP_LOCKED", {
          attemptsLeft: 0,
          lockedUntil: lockUntil.toISOString(),
        });
      }
      const attemptsLeft = OTP_MAX_ATTEMPTS - attempts;
      throw new AppError(
        400,
        `That code is incorrect. ${attemptsLeft} attempt${attemptsLeft === 1 ? "" : "s"} remaining.`,
        "OTP_INVALID",
        { attemptsLeft },
      );
    }

    if (!(await this.dependencies.repository.markUsed(challenge.id, now, OTP_MAX_ATTEMPTS))) {
      throw new AppError(400, "That code is invalid or has expired.", "OTP_INVALID");
    }
  }
}

export const otpService = new OtpService({
  repository: otpRepository,
  users: userRepository,
  deliver: deliverOtp,
  now: () => new Date(),
  generateCode: () => randomInt(100_000, 1_000_000).toString(),
  secret: env.OTP_HMAC_SECRET,
});
