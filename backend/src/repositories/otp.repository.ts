import { Types } from "mongoose";
import { OtpChallenge, OtpSend, type OtpChallengeDocument, type OtpPurpose } from "../models/otp.js";

export type OtpRecord = {
  id: string;
  userId: string;
  purpose: OtpPurpose;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  usedAt: Date | null;
  createdAt: Date;
};
export type SendReservation = { id: string; sentAt: Date };
export type SendLimit = { allowed: boolean; retryAfterSeconds: number; reservation?: SendReservation };

const COOLDOWN_MS = 60_000;
const HOURLY_LIMIT = 5;
const HOUR_MS = 60 * 60 * 1000;

function toRecord(record: OtpChallengeDocument): OtpRecord {
  return {
    id: record._id.toString(),
    userId: record.userId.toString(),
    purpose: record.purpose as OtpPurpose,
    codeHash: record.codeHash,
    expiresAt: record.expiresAt,
    attempts: record.attempts,
    usedAt: record.usedAt ?? null,
    createdAt: record.createdAt,
  };
}

function secondsUntilNextSend(lastSentAt: Date | null | undefined, sendTimes: Date[], now: Date): number {
  const cooldownRemaining = lastSentAt ? Math.ceil((lastSentAt.getTime() + COOLDOWN_MS - now.getTime()) / 1000) : 0;
  if (cooldownRemaining > 0) return cooldownRemaining;
  if (sendTimes.length >= HOURLY_LIMIT)
    return Math.max(1, Math.ceil((sendTimes[0]!.getTime() + HOUR_MS - now.getTime()) / 1000));
  return 0;
}

export const otpRepository = {
  async reserveSend(userId: string, now: Date): Promise<SendLimit> {
    const reservation = { _id: new Types.ObjectId(), createdAt: now };
    const hourAgo = new Date(now.getTime() - HOUR_MS);
    try {
      const record = await OtpSend.findOneAndUpdate(
        {
          userId,
          $and: [
            {
              $or: [
                { lastSentAt: { $exists: false } },
                { lastSentAt: { $lte: new Date(now.getTime() - COOLDOWN_MS) } },
              ],
            },
            { $or: [{ "sends.4": { $exists: false } }, { "sends.4.createdAt": { $lte: hourAgo } }] },
          ],
        },
        [
          {
            $set: {
              sends: {
                $filter: {
                  input: { $ifNull: ["$sends", []] },
                  as: "send",
                  cond: { $gt: ["$$send.createdAt", hourAgo] },
                },
              },
            },
          },
          { $set: { lastSentAt: now, sends: { $concatArrays: ["$sends", [reservation]] } } },
        ],
        { new: true, upsert: true },
      ).lean();
      if (record)
        return { allowed: true, retryAfterSeconds: 0, reservation: { id: reservation._id.toString(), sentAt: now } };
    } catch (error) {
      if (!(typeof error === "object" && error !== null && "code" in error && error.code === 11000)) throw error;
    }
    const current = await OtpSend.findOne({ userId }).lean();
    const sends = (current?.sends ?? []).filter((send) => send.createdAt > hourAgo).map((send) => send.createdAt);
    return { allowed: false, retryAfterSeconds: secondsUntilNextSend(current?.lastSentAt, sends, now) || 1 };
  },

  async rollbackSend(userId: string, reservationId: string): Promise<void> {
    await OtpSend.updateOne({ userId }, { $pull: { sends: { _id: new Types.ObjectId(reservationId) } } });
  },

  async invalidateOlder(userId: string, purpose: OtpPurpose, now: Date, exceptChallengeId: string): Promise<void> {
    await OtpChallenge.updateMany(
      { userId, purpose, usedAt: null, _id: { $ne: exceptChallengeId } },
      { $set: { usedAt: now } },
    );
  },

  async create(input: Omit<OtpRecord, "id" | "createdAt" | "attempts" | "usedAt">): Promise<OtpRecord> {
    const challenge = await OtpChallenge.create({
      userId: input.userId,
      purpose: input.purpose,
      codeHash: input.codeHash,
      expiresAt: input.expiresAt,
      attempts: 0,
    });
    return toRecord(challenge);
  },

  async cancel(challengeId: string, now: Date): Promise<void> {
    await OtpChallenge.updateOne({ _id: challengeId, usedAt: null }, { $set: { usedAt: now } });
  },

  async findActive(userId: string, purpose: OtpPurpose, now: Date): Promise<OtpRecord | null> {
    const record = await OtpChallenge.findOne({ userId, purpose, usedAt: null, expiresAt: { $gt: now } })
      .select("+codeHash")
      .sort({ createdAt: -1 })
      .lean();
    return record ? toRecord(record as OtpChallengeDocument) : null;
  },

  async findLatestExpired(userId: string, purpose: OtpPurpose, now: Date): Promise<OtpRecord | null> {
    const record = await OtpChallenge.findOne({ userId, purpose, usedAt: null, expiresAt: { $lte: now } })
      .select("+codeHash")
      .sort({ createdAt: -1 })
      .lean();
    return record ? toRecord(record as OtpChallengeDocument) : null;
  },

  async recordWrongAttempt(challengeId: string, now: Date, maxAttempts: number): Promise<number | null> {
    const record = await OtpChallenge.findOneAndUpdate(
      { _id: challengeId, usedAt: null, expiresAt: { $gt: now }, attempts: { $lt: maxAttempts } },
      { $inc: { attempts: 1 } },
      { new: true },
    )
      .select("attempts")
      .lean();
    return record?.attempts ?? null;
  },

  async markUsed(challengeId: string, now: Date, maxAttempts: number): Promise<boolean> {
    const result = await OtpChallenge.updateOne(
      { _id: challengeId, usedAt: null, expiresAt: { $gt: now }, attempts: { $lt: maxAttempts } },
      { $set: { usedAt: now } },
    );
    return result.modifiedCount === 1;
  },
};
