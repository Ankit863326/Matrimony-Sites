import rateLimit from "express-rate-limit";

export const otpIpRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many verification requests. Please wait before trying again.", code: "OTP_IP_RATE_LIMITED" },
});
