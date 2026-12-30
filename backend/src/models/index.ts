import mongoose, { type HydratedDocument, type InferSchemaType, type Model, type Schema as MongooseSchema } from "mongoose";

const { Schema, model, models } = mongoose;
const objectId = Schema.Types.ObjectId;
const trimmed = { type: String, trim: true } as const;
const imageSchema = new Schema({ url: { ...trimmed, required: true }, publicId: trimmed, isPrimary: { type: Boolean, default: false } }, { _id: true });
const pagePlugin = (schema: MongooseSchema): void => { schema.set("toJSON", { virtuals: true, versionKey: false }); };

const userSchema = new Schema({
  fullName: { ...trimmed, required: true, minlength: 2, maxlength: 80 },
  mobile: { ...trimmed, required: true, lowercase: true, match: /^\+?[1-9]\d{7,14}$/ },
  email: { ...trimmed, required: true, lowercase: true, match: /^\S+@\S+\.\S+$/ },
  passwordHash: { type: String, required: true, select: false },
  dateOfBirth: { type: Date, required: true },
  role: { type: String, enum: ["CUSTOMER"], default: "CUSTOMER" },
  status: { type: String, enum: ["ACTIVE", "SUSPENDED", "PENDING_DELETION"], default: "ACTIVE" },
  isAdultVerified: { type: Boolean, default: false },
  isEmailVerified: { type: Boolean, default: false },
  isMobileVerified: { type: Boolean, default: false },
  emailVerificationLockedUntil: { type: Date, select: false },
  preferredLanguage: { type: String, enum: ["en", "hi"], default: "en" },
  consentAcceptedAt: { type: Date, required: true },
  refreshTokens: [{ tokenHash: { type: String, select: false }, expiresAt: Date, createdAt: { type: Date, default: Date.now } }],
  loginAttempts: { type: Number, default: 0, select: false },
  lockUntil: { type: Date, select: false },
  blockedUsers: [{ type: objectId, ref: "User" }],
  deletedAt: Date,
}, { timestamps: true });
userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ mobile: 1 }, { unique: true });
userSchema.index({ status: 1 });
userSchema.index({ blockedUsers: 1 });
pagePlugin(userSchema);
type UserFields = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserFields>;
export const User = (models.User as Model<UserFields> | undefined) || model<UserFields>("User", userSchema);

const adminSchema = new Schema({
  name: { ...trimmed, required: true, maxlength: 80 },
  email: { ...trimmed, required: true, lowercase: true, unique: true },
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ["SUPER_ADMIN", "MANAGER", "SUPPORT"], required: true },
  active: { type: Boolean, default: true }, lastLoginAt: Date,
}, { timestamps: true });
pagePlugin(adminSchema);
type AdminFields = InferSchemaType<typeof adminSchema>;
export type AdminDocument = HydratedDocument<AdminFields>;
export const Admin = (models.Admin as Model<AdminFields> | undefined) || model<AdminFields>("Admin", adminSchema);

const profileSchema = new Schema({
  user: { type: objectId, ref: "User", required: true, unique: true, index: true },
  displayName: { ...trimmed, required: true, maxlength: 60 },
  gender: { type: String, enum: ["WOMAN", "MAN", "NON_BINARY", "PREFER_NOT_TO_SAY", "FEMALE", "MALE", "OTHER"], required: true },
  dateOfBirth: { type: Date, index: true },
  address: {
    line: { ...trimmed, maxlength: 200 },
    city: { ...trimmed, maxlength: 80 },
    state: { ...trimmed, maxlength: 80 },
    pin: { ...trimmed, match: /^\d{6}$/ },
  },
  phone: { ...trimmed, match: /^[6-9]\d{9}$/ },
  city: { ...trimmed, required: true, maxlength: 80, index: true },
  state: { ...trimmed, maxlength: 80 }, country: { ...trimmed, required: true, default: "India", maxlength: 80 },
  bio: { ...trimmed, maxlength: 600, default: "" }, interests: [{ type: String, trim: true, maxlength: 40 }], languages: [{ type: String, trim: true, maxlength: 40 }],
  meetingPreferences: {
    city: { ...trimmed, maxlength: 80 },
    venueType: { ...trimmed, maxlength: 80 },
    days: [{ type: String, trim: true, maxlength: 16 }],
    timeSlot: { ...trimmed, maxlength: 16 },
    notes: { ...trimmed, maxlength: 500 },
  },
  consents: {
    adult: { type: Boolean, default: false }, adultAt: Date,
    terms: { type: Boolean, default: false }, termsAt: Date,
    safety: {
      publicPlace: { type: Boolean, default: false },
      noMoney: { type: Boolean, default: false },
      noPromise: { type: Boolean, default: false },
    },
    safetyAt: Date,
  },
  onboardingStatus: { type: String, enum: ["draft", "submitted", "verified", "rejected"], default: "draft", index: true },
  onboardingStep: { type: Number, min: 1, max: 4, default: 1 },
  submittedAt: { type: Date, index: true },
  reviewedAt: Date,
  reviewedBy: { type: objectId, ref: "Admin" },
  rejectionReason: { ...trimmed, maxlength: 500 },
  photos: { type: [imageSchema], default: [], validate: [(items: unknown[]) => items.length <= 6, "At most six photos are allowed"] },
  preferences: {
    categories: [{ type: String, trim: true }], ageMin: { type: Number, min: 18, max: 100, default: 18 }, ageMax: { type: Number, min: 18, max: 100, default: 80 },
    locations: [{ type: String, trim: true }], connectionScope: { type: String, enum: ["DOMESTIC", "INTERNATIONAL", "BOTH"], default: "BOTH" },
  },
  privacy: {
    showProfile: { type: Boolean, default: true }, showCity: { type: Boolean, default: true }, showLastActive: { type: Boolean, default: true }, allowFriendRequests: { type: Boolean, default: true },
  },
  verification: { photoReviewed: { type: Boolean, default: false }, identityAttested: { type: Boolean, default: false } },
  status: { type: String, enum: ["DRAFT", "ACTIVE", "HIDDEN", "SUSPENDED"], default: "DRAFT", index: true },
  lastActiveAt: { type: Date, default: Date.now },
}, { timestamps: true });
profileSchema.index({ status: 1, city: 1, gender: 1 });
profileSchema.index({ onboardingStatus: 1, "address.city": 1, submittedAt: -1 });
profileSchema.index({ "meetingPreferences.city": 1, onboardingStatus: 1 });
profileSchema.index({ displayName: "text", bio: "text", interests: "text" });
pagePlugin(profileSchema);
export const Profile = models.Profile || model("Profile", profileSchema);

const membershipPlanSchema = new Schema({
  name: { ...trimmed, required: true, unique: true }, slug: { ...trimmed, required: true, unique: true, lowercase: true },
  description: { ...trimmed, required: true, maxlength: 400 }, durationDays: { type: Number, required: true, min: 1, max: 3650 },
  price: { type: Number, required: true, min: 0 }, currency: { type: String, default: "INR" }, features: [{ type: String, trim: true }], active: { type: Boolean, default: true }, sortOrder: { type: Number, default: 0 },
}, { timestamps: true });
pagePlugin(membershipPlanSchema);
export const MembershipPlan = models.MembershipPlan || model("MembershipPlan", membershipPlanSchema);

const membershipSchema = new Schema({
  user: { type: objectId, ref: "User", required: true, index: true }, plan: { type: objectId, ref: "MembershipPlan", required: true },
  status: { type: String, enum: ["ACTIVE", "EXPIRED", "CANCELLED", "PENDING"], default: "PENDING", index: true }, startsAt: Date, expiresAt: { type: Date, required: true, index: true },
}, { timestamps: true });
membershipSchema.index({ user: 1, status: 1 });
pagePlugin(membershipSchema);
export const Membership = models.Membership || model("Membership", membershipSchema);

const paymentRequestSchema = new Schema({
  referenceId: { ...trimmed, required: true, unique: true, index: true }, user: { type: objectId, ref: "User", required: true, index: true }, plan: { type: objectId, ref: "MembershipPlan" },
  purpose: { type: String, enum: ["MEMBERSHIP", "MEETING_COORDINATION"], default: "MEMBERSHIP", index: true },
  amount: { type: Number, required: true, min: 0 }, status: { type: String, enum: ["PENDING", "SUBMITTED", "APPROVED", "REJECTED", "EXPIRED"], default: "PENDING", index: true },
  chosenChannel: { type: String, enum: ["whatsapp", "telegram"], required: true }, utr: { ...trimmed, uppercase: true }, proofImage: imageSchema,
  proofData: { type: Buffer, select: false }, proofContentType: { type: String, select: false }, proofFileName: { ...trimmed, select: false },
  expiresAt: { type: Date, required: true, index: true }, reviewedBy: { type: objectId, ref: "Admin" }, reviewedAt: Date, rejectionReason: { ...trimmed, maxlength: 300 },
}, { timestamps: true });
paymentRequestSchema.index({ utr: 1 }, { unique: true, sparse: true });
paymentRequestSchema.index({ user: 1, purpose: 1, status: 1 });
pagePlugin(paymentRequestSchema);
export const PaymentRequest = models.PaymentRequest || model("PaymentRequest", paymentRequestSchema);

const paymentSchema = new Schema({
  user: { type: objectId, ref: "User", required: true, index: true }, membership: { type: objectId, ref: "Membership" }, paymentRequest: { type: objectId, ref: "PaymentRequest" },
  amount: { type: Number, required: true, min: 0 }, receiptNumber: { ...trimmed, required: true, unique: true }, receiptFile: imageSchema, paidAt: { type: Date, default: Date.now },
}, { timestamps: true });
pagePlugin(paymentSchema);
export const Payment = models.Payment || model("Payment", paymentSchema);

const refundSchema = new Schema({
  payment: { type: objectId, ref: "Payment", required: true, index: true }, user: { type: objectId, ref: "User", required: true }, amount: { type: Number, required: true, min: 0 },
  status: { type: String, enum: ["REQUESTED", "APPROVED", "REJECTED", "PROCESSED"], default: "REQUESTED" }, reason: { ...trimmed, maxlength: 500 }, processedAt: Date, processedBy: { type: objectId, ref: "Admin" },
}, { timestamps: true });
pagePlugin(refundSchema);
export const Refund = models.Refund || model("Refund", refundSchema);

const friendshipRequestSchema = new Schema({
  sender: { type: objectId, ref: "User", required: true, index: true }, recipient: { type: objectId, ref: "User", required: true, index: true }, message: { ...trimmed, maxlength: 240 },
  status: { type: String, enum: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED"], default: "PENDING", index: true }, respondedAt: Date,
}, { timestamps: true });
friendshipRequestSchema.index({ sender: 1, recipient: 1 }, { unique: true });
pagePlugin(friendshipRequestSchema);
export const FriendshipRequest = models.FriendshipRequest || model("FriendshipRequest", friendshipRequestSchema);

const conversationSchema = new Schema({
  participants: [{ type: objectId, ref: "User", required: true }], friendshipRequest: { type: objectId, ref: "FriendshipRequest" }, lastMessageAt: Date,
}, { timestamps: true });
conversationSchema.index({ participants: 1 });
pagePlugin(conversationSchema);
export const Conversation = models.Conversation || model("Conversation", conversationSchema);

const messageSchema = new Schema({
  conversation: { type: objectId, ref: "Conversation", required: true, index: true }, sender: { type: objectId, ref: "User", required: true }, body: { ...trimmed, maxlength: 2000 }, attachments: [imageSchema], readBy: [{ type: objectId, ref: "User" }], deletedAt: Date,
}, { timestamps: true });
messageSchema.index({ conversation: 1, createdAt: -1 });
pagePlugin(messageSchema);
export const Message = models.Message || model("Message", messageSchema);

const notificationSchema = new Schema({
  user: { type: objectId, ref: "User", required: true, index: true }, type: { ...trimmed, required: true }, title: { ...trimmed, required: true, maxlength: 120 }, body: { ...trimmed, maxlength: 500 }, data: Schema.Types.Mixed, readAt: Date,
}, { timestamps: true });
notificationSchema.index({ user: 1, createdAt: -1 });
pagePlugin(notificationSchema);
export const Notification = models.Notification || model("Notification", notificationSchema);

const categorySchema = new Schema({ name: { ...trimmed, required: true, unique: true }, slug: { ...trimmed, required: true, unique: true, lowercase: true }, description: { ...trimmed, maxlength: 300 }, scope: { type: String, enum: ["DOMESTIC", "INTERNATIONAL", "BOTH"], default: "BOTH" }, active: { type: Boolean, default: true }, icon: { ...trimmed, maxlength: 80 } }, { timestamps: true });
pagePlugin(categorySchema);
export const Category = models.Category || model("Category", categorySchema);

const bannerSchema = new Schema({ title: { ...trimmed, required: true }, subtitle: { ...trimmed, maxlength: 300 }, image: imageSchema, ctaLabel: { ...trimmed, maxlength: 40 }, ctaUrl: { ...trimmed, maxlength: 300 }, active: { type: Boolean, default: true }, startsAt: Date, endsAt: Date }, { timestamps: true });
pagePlugin(bannerSchema);
export const Banner = models.Banner || model("Banner", bannerSchema);

const ticketSchema = new Schema({ user: { type: objectId, ref: "User", required: true, index: true }, subject: { ...trimmed, required: true, maxlength: 150 }, message: { ...trimmed, required: true, maxlength: 2000 }, category: { type: String, enum: ["ACCOUNT", "SAFETY", "MEMBERSHIP", "GENERAL"], default: "GENERAL" }, status: { type: String, enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"], default: "OPEN", index: true }, assignedTo: { type: objectId, ref: "Admin" }, responses: [{ body: { ...trimmed, maxlength: 2000 }, authorType: { type: String, enum: ["USER", "ADMIN"] }, author: { type: objectId }, createdAt: { type: Date, default: Date.now } }] }, { timestamps: true });
pagePlugin(ticketSchema);
export const SupportTicket = models.SupportTicket || model("SupportTicket", ticketSchema);

const reportSchema = new Schema({ reporter: { type: objectId, ref: "User", required: true, index: true }, reportedUser: { type: objectId, ref: "User", required: true, index: true }, reason: { type: String, enum: ["HARASSMENT", "FAKE_PROFILE", "INAPPROPRIATE_CONTENT", "SPAM", "OTHER"], required: true }, details: { ...trimmed, maxlength: 1000 }, status: { type: String, enum: ["OPEN", "UNDER_REVIEW", "RESOLVED", "DISMISSED"], default: "OPEN" }, reviewedBy: { type: objectId, ref: "Admin" }, reviewedAt: Date }, { timestamps: true });
reportSchema.index({ reporter: 1, reportedUser: 1 });
pagePlugin(reportSchema);
export const Report = models.Report || model("Report", reportSchema);

const settingsSchema = new Schema({
  key: { type: String, default: "default", unique: true },
  siteName: { ...trimmed, default: "Lovely Friendship Club" },
  supportWhatsapp: { ...trimmed },
  payment: {
    channels: [{ type: String, enum: ["whatsapp", "telegram"] }],
    whatsappInstructions: { ...trimmed, maxlength: 1000 },
    telegramInstructions: { ...trimmed, maxlength: 1000 },
    whatsappUrl: { ...trimmed, maxlength: 300 },
    telegramUrl: { ...trimmed, maxlength: 300 },
    upiId: { ...trimmed, maxlength: 120 },
    upiQrUrl: { ...trimmed, maxlength: 1000 },
    refundPolicyUrl: { ...trimmed, maxlength: 300 },
  },
  onboarding: {
    meetingFee: { type: Number, min: 0, max: 100000, default: 499 },
    venueTypes: [{ type: String, trim: true, maxlength: 80 }],
    safetyCopy: {
      publicPlace: { en: { ...trimmed, maxlength: 300 }, hi: { ...trimmed, maxlength: 300 } },
      noMoney: { en: { ...trimmed, maxlength: 300 }, hi: { ...trimmed, maxlength: 300 } },
      noPromise: { en: { ...trimmed, maxlength: 300 }, hi: { ...trimmed, maxlength: 300 } },
    },
  },
  maintenanceMode: { type: Boolean, default: false },
}, { timestamps: true });
pagePlugin(settingsSchema);
export const WebsiteSettings = models.WebsiteSettings || model("WebsiteSettings", settingsSchema);

const auditSchema = new Schema({ actorType: { type: String, enum: ["USER", "ADMIN", "SYSTEM"], required: true }, actor: { type: objectId }, action: { ...trimmed, required: true }, entityType: { ...trimmed, required: true }, entityId: { type: objectId }, ip: { ...trimmed, maxlength: 64 }, metadata: Schema.Types.Mixed }, { timestamps: true });
auditSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
pagePlugin(auditSchema);
export const AuditLog = models.AuditLog || model("AuditLog", auditSchema);
