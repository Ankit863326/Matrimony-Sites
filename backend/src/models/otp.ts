import mongoose, { type InferSchemaType, type Model, type Types } from "mongoose";

const { Schema, model, models } = mongoose;
export type OtpPurpose = "email_verify" | "password_reset" | "login_2fa";

const otpChallengeSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    purpose: { type: String, enum: ["email_verify", "password_reset", "login_2fa"], required: true },
    codeHash: { type: String, required: true, select: false },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0, min: 0 },
    usedAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpChallengeSchema.index({ userId: 1, purpose: 1, createdAt: -1 });
export type OtpChallengeDocument = InferSchemaType<typeof otpChallengeSchema> & { _id: Types.ObjectId };
export const OtpChallenge =
  (models.OtpChallenge as Model<OtpChallengeDocument> | undefined) ||
  model<OtpChallengeDocument>("OtpChallenge", otpChallengeSchema);

const otpSendSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    lastSentAt: Date,
    sends: [{ _id: { type: Schema.Types.ObjectId, required: true }, createdAt: { type: Date, required: true } }],
  },
  { timestamps: true },
);
otpSendSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 86_400 });
export type OtpSendDocument = InferSchemaType<typeof otpSendSchema> & { _id: Types.ObjectId };
export const OtpSend =
  (models.OtpSend as Model<OtpSendDocument> | undefined) || model<OtpSendDocument>("OtpSend", otpSendSchema);
