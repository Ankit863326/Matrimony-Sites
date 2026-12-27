import { describe, expect, it, vi } from "vitest";
import type { OtpPurpose, OtpRecord, SendLimit } from "../src/repositories/otp.repository.js";
import { OTP_EXPIRY_MS, OTP_HOURLY_SEND_LIMIT, OTP_LOCK_MS, OtpService } from "../src/services/otp.service.js";
import { AppError } from "../src/utils/http.js";
import { createOtp } from "../src/utils/security.js";

class MemoryOtpRepository {
  records: OtpRecord[] = [];
  sends: Date[] = [];
  nextId = 0;

  async reserveSend(_userId: string, now: Date): Promise<SendLimit> {
    const recent = this.sends.filter((sentAt) => now.getTime() - sentAt.getTime() < 3_600_000);
    const last = recent.at(-1);
    if (last && now.getTime() - last.getTime() < 60_000) {
      return { allowed: false, retryAfterSeconds: Math.ceil((last.getTime() + 60_000 - now.getTime()) / 1000) };
    }
    if (recent.length >= OTP_HOURLY_SEND_LIMIT) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil((recent[0]!.getTime() + 3_600_000 - now.getTime()) / 1000),
      };
    }
    this.sends.push(now);
    return { allowed: true, retryAfterSeconds: 0, reservation: { id: `${this.nextId++}`, sentAt: now } };
  }

  async rollbackSend(_userId: string, _reservationId: string): Promise<void> {
    void _userId;
    void _reservationId;
    this.sends.pop();
  }

  async invalidateOlder(userId: string, purpose: OtpPurpose, now: Date, exceptChallengeId: string): Promise<void> {
    this.records.forEach((record) => {
      if (record.userId === userId && record.purpose === purpose && record.id !== exceptChallengeId && !record.usedAt)
        record.usedAt = now;
    });
  }

  async create(input: Omit<OtpRecord, "id" | "createdAt" | "attempts" | "usedAt">): Promise<OtpRecord> {
    const record: OtpRecord = {
      ...input,
      id: `${this.nextId++}`,
      createdAt: new Date(input.expiresAt.getTime() - OTP_EXPIRY_MS),
      attempts: 0,
      usedAt: null,
    };
    this.records.push(record);
    return record;
  }

  async cancel(challengeId: string, now: Date): Promise<void> {
    const record = this.records.find((item) => item.id === challengeId);
    if (record) record.usedAt = now;
  }

  async findActive(userId: string, purpose: OtpPurpose, now: Date): Promise<OtpRecord | null> {
    return (
      this.records.find(
        (item) => item.userId === userId && item.purpose === purpose && !item.usedAt && item.expiresAt > now,
      ) ?? null
    );
  }

  async findLatestExpired(userId: string, purpose: OtpPurpose, now: Date): Promise<OtpRecord | null> {
    return (
      this.records.find(
        (item) => item.userId === userId && item.purpose === purpose && !item.usedAt && item.expiresAt <= now,
      ) ?? null
    );
  }

  async recordWrongAttempt(challengeId: string, _now: Date, maxAttempts: number): Promise<number | null> {
    const record = this.records.find((item) => item.id === challengeId && item.attempts < maxAttempts && !item.usedAt);
    if (!record) return null;
    record.attempts += 1;
    return record.attempts;
  }

  async markUsed(challengeId: string, now: Date, maxAttempts: number): Promise<boolean> {
    const record = this.records.find(
      (item) => item.id === challengeId && item.attempts < maxAttempts && !item.usedAt && item.expiresAt > now,
    );
    if (!record) return false;
    record.usedAt = now;
    return true;
  }
}

function fixture(code = "123456") {
  let time = new Date("2026-01-01T00:00:00.000Z");
  const repository = new MemoryOtpRepository();
  const user = { emailVerificationLockedUntil: undefined as Date | undefined };
  const deliver = vi.fn(async () => {});
  const service = new OtpService({
    repository,
    users: {
      async findById() {
        return user;
      },
      async setEmailVerificationLock(_userId, until) {
        user.emailVerificationLockedUntil = until;
      },
    },
    deliver,
    now: () => new Date(time),
    generateCode: () => code,
    secret: "unit-test-only-hmac-secret-at-least-32-chars",
  });
  return {
    service,
    repository,
    user,
    deliver,
    advance: (milliseconds: number) => {
      time = new Date(time.getTime() + milliseconds);
    },
  };
}

describe("OTP service", () => {
  it("generates six numeric digits with the cryptographic generator", () => {
    expect(createOtp()).toMatch(/^\d{6}$/);
  });

  it("stores only a keyed hash and expires after ten minutes", async () => {
    const { service, repository } = fixture();
    const issued = await service.issue({
      userId: "member-1",
      email: "member@example.test",
      purpose: "email_verify",
      language: "en",
    });
    expect(repository.records[0]?.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(repository.records[0]?.codeHash).not.toBe("123456");
    expect(issued.expiresAt.getTime() - repository.records[0]!.createdAt.getTime()).toBe(OTP_EXPIRY_MS);
  });

  it("accepts one code only once using a timing-safe hash comparison", async () => {
    const { service } = fixture();
    await service.issue({ userId: "member-1", email: "member@example.test", purpose: "email_verify", language: "en" });
    await expect(service.verify("member-1", "email_verify", "123456")).resolves.toBeUndefined();
    await expect(service.verify("member-1", "email_verify", "123456")).rejects.toMatchObject({ code: "OTP_INVALID" });
    await expect(service.verify("member-1", "email_verify", "123455")).rejects.toMatchObject({ code: "OTP_INVALID" });
  });

  it("invalidates older codes when a new code is issued", async () => {
    const { service, repository, advance } = fixture();
    await service.issue({ userId: "member-1", email: "member@example.test", purpose: "email_verify", language: "en" });
    advance(60_000);
    await service.issue({ userId: "member-1", email: "member@example.test", purpose: "email_verify", language: "en" });
    expect(repository.records[0]?.usedAt).not.toBeNull();
    await expect(service.verify("member-1", "email_verify", "123456")).resolves.toBeUndefined();
  });

  it("returns an expired-code message after ten minutes", async () => {
    const { service, advance } = fixture();
    await service.issue({ userId: "member-1", email: "member@example.test", purpose: "email_verify", language: "en" });
    advance(OTP_EXPIRY_MS);
    await expect(service.verify("member-1", "email_verify", "123456")).rejects.toMatchObject({ code: "OTP_EXPIRED" });
  });

  it("reports remaining attempts and locks the user after five wrong codes", async () => {
    const { service, user } = fixture();
    await service.issue({ userId: "member-1", email: "member@example.test", purpose: "email_verify", language: "en" });
    await expect(service.verify("member-1", "email_verify", "000000")).rejects.toMatchObject({
      code: "OTP_INVALID",
      details: { attemptsLeft: 4 },
    });
    for (let attempt = 1; attempt < 5; attempt += 1) {
      await expect(service.verify("member-1", "email_verify", "000000")).rejects.toBeInstanceOf(AppError);
    }
    expect(user.emailVerificationLockedUntil?.getTime()).toBe(
      new Date("2026-01-01T00:00:00.000Z").getTime() + OTP_LOCK_MS,
    );
    await expect(service.verify("member-1", "email_verify", "123456")).rejects.toMatchObject({ code: "OTP_LOCKED" });
  });

  it("enforces the resend cooldown and five-send hourly cap", async () => {
    const { service, advance } = fixture();
    const input = {
      userId: "member-1",
      email: "member@example.test",
      purpose: "email_verify" as const,
      language: "en" as const,
    };
    await service.issue(input);
    await expect(service.issue(input)).rejects.toMatchObject({
      code: "OTP_SEND_LIMIT",
      details: { resendAvailableInSeconds: 60 },
    });
    for (let send = 1; send < OTP_HOURLY_SEND_LIMIT; send += 1) {
      advance(60_000);
      await service.issue(input);
    }
    advance(60_000);
    await expect(service.issue(input)).rejects.toMatchObject({ code: "OTP_SEND_LIMIT" });
  });

  it("releases a send reservation when email delivery fails", async () => {
    const { service, repository, deliver } = fixture();
    deliver.mockRejectedValueOnce(new Error("SMTP unavailable"));
    const input = {
      userId: "member-1",
      email: "member@example.test",
      purpose: "email_verify" as const,
      language: "en" as const,
    };
    await expect(service.issue(input)).rejects.toMatchObject({ code: "EMAIL_DELIVERY_FAILED" });
    expect(repository.sends).toHaveLength(0);
    await expect(service.issue(input)).resolves.toBeDefined();
  });
});
