import { z } from "zod";

export const DEFAULT_ONBOARDING_SETTINGS = {
  onboarding: {
    meetingFee: 499,
    venueTypes: ["Café", "Restaurant", "Mall food court", "Public park (daytime)", "Hotel lobby café"],
    safetyCopy: {
      publicPlace: {
        en: "I will meet only in a public place and tell a trusted person where I am going.",
        hi: "मैं केवल सार्वजनिक स्थान पर मिलूँगा/मिलूँगी और किसी भरोसेमंद व्यक्ति को बताऊँगा/बताऊँगी।",
      },
      noMoney: {
        en: "I will never share my OTP or UPI PIN, or send money to the other member.",
        hi: "मैं अपना OTP या UPI PIN साझा नहीं करूँगा/करूँगी और दूसरे सदस्य को पैसे नहीं भेजूँगा/भेजूँगी।",
      },
      noPromise: {
        en: "The fee is for meeting coordination; no particular result is promised.",
        hi: "यह शुल्क मुलाक़ात के समन्वय के लिए है; किसी परिणाम का वादा नहीं है।",
      },
    },
  },
  payment: {
    channels: ["whatsapp", "telegram"],
    whatsappInstructions: "",
    telegramInstructions: "",
    whatsappUrl: "",
    telegramUrl: "",
    upiId: "",
    upiQrUrl: "",
  },
} as const;

const trimmedText = (min: number, max: number) => z.string().trim().min(min).max(max);
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});

export const onboardingStepOneSchema = z.object({
  fullName: trimmedText(2, 80),
  gender: z.enum(["FEMALE", "MALE", "OTHER"]),
  dateOfBirth: dateOnly,
  address: z.object({
    line: trimmedText(3, 200),
    city: trimmedText(2, 80),
    state: trimmedText(2, 80),
    pin: z.string().regex(/^\d{6}$/, "PIN code must be 6 digits."),
  }).strict(),
  phone: z.string().trim().max(10).optional().transform((value) => value || "").refine((value) => value === "" || /^[6-9]\d{9}$/.test(value), "Enter a valid 10-digit Indian mobile number."),
  consents: z.object({ adult: z.literal(true), terms: z.literal(true) }).strict(),
}).strict();

export const onboardingStepTwoSchema = z.object({
  meetingPreferences: z.object({
    city: trimmedText(2, 80),
    venueType: trimmedText(2, 80),
    days: z.array(z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"])).min(1).max(7),
    timeSlot: z.enum(["MORNING", "AFTERNOON", "EVENING"]),
    notes: z.string().trim().max(500).optional().default(""),
  }).strict(),
  safety: z.object({
    publicPlace: z.literal(true),
    noMoney: z.literal(true),
    noPromise: z.literal(true),
  }).strict(),
}).strict();

export const onboardingSettingsSchema = z.object({
  meetingFee: z.number().finite().min(0).max(100000),
  venueTypes: z.array(trimmedText(2, 80)).min(1).max(12),
  safetyCopy: z.object({
    publicPlace: z.object({ en: trimmedText(10, 300), hi: trimmedText(10, 300) }).strict(),
    noMoney: z.object({ en: trimmedText(10, 300), hi: trimmedText(10, 300) }).strict(),
    noPromise: z.object({ en: trimmedText(10, 300), hi: trimmedText(10, 300) }).strict(),
  }).strict(),
  payment: z.object({
    channels: z.array(z.enum(["whatsapp", "telegram"])).min(1).max(2),
    whatsappInstructions: z.string().trim().max(1000).default(""),
    telegramInstructions: z.string().trim().max(1000).default(""),
    whatsappUrl: z.string().trim().url().max(300).or(z.literal("")).default(""),
    telegramUrl: z.string().trim().url().max(300).or(z.literal("")).default(""),
    upiId: z.string().trim().max(120).default(""),
    upiQrUrl: z.string().trim().url().max(1000).or(z.literal("")).default(""),
  }).strict(),
}).strict();

export const onboardingReviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(500).optional().default(""),
}).strict().refine((value) => value.decision !== "reject" || value.reason.length >= 3, {
  message: "A reason is required when rejecting onboarding.",
  path: ["reason"],
});

export const paymentReviewSchema = z.object({
  decision: z.enum(["approve", "reject"]),
  reason: z.string().trim().max(300).optional().default(""),
}).strict().refine((value) => value.decision !== "reject" || value.reason.length >= 3, {
  message: "A reason is required when rejecting payment.",
  path: ["reason"],
});

export function onboardingResumeStep(status: string | undefined, step: number | undefined, paymentStatus: string | undefined): number {
  if (status === "submitted" || paymentStatus === "SUBMITTED" || paymentStatus === "APPROVED") return 4;
  if (status === "rejected") return 1;
  if (status === "verified" && paymentStatus !== "APPROVED") return 4;
  if (status === "verified" && paymentStatus === "APPROVED") return 5;
  return Math.min(3, Math.max(1, step ?? 1));
}

export function canSendMemberRequests(onboardingStatus: string | undefined, paymentStatus: string | undefined): boolean {
  return onboardingStatus === "verified" && paymentStatus === "APPROVED";
}

export function canReleasePrivateContact(acceptedByBoth: boolean, memberPaymentApproved: boolean, otherPaymentApproved: boolean): boolean {
  return acceptedByBoth && memberPaymentApproved && otherPaymentApproved;
}

export function reviewedOnboardingStatus(decision: "approve" | "reject"): "verified" | "rejected" {
  return decision === "approve" ? "verified" : "rejected";
}
