import { Router } from "express";
import multer from "multer";
import { loginAdmin, getCsrf, forgotPassword, loginCustomer, logout, refresh, register, requestVerificationOtp, resetPassword, verifyAccount } from "../controllers/auth.controller.js";
import { getMe, getProfile, listProfiles, updateMyProfile, uploadMyPhoto } from "../controllers/profile.controller.js";
import { health, listCategories, listPlans, myMembership, publicSettings } from "../controllers/public.controller.js";
import { blockUser, createSupportTicket, listFriendRequests, listMyTickets, listNotifications, markNotificationRead, reportUser, requestAccountDeletion, respondFriendRequest, sendFriendRequest, unblockUser } from "../controllers/social.controller.js";
import { authenticate, authenticateIfPresent, requireAdmin, requireUser } from "../middleware/auth.js";
import { otpIpRateLimit } from "../middleware/otp-rate-limit.js";
import { Report, SupportTicket } from "../models/index.js";
import { asyncHandler, getPagination, paged } from "../utils/http.js";

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 }, fileFilter: (_req, file, callback) => callback(null, ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) });
export const api = Router();

api.get("/health", health);
api.get("/public/status", health);
api.get("/auth/csrf", getCsrf);
api.post("/auth/register", otpIpRateLimit, register);
api.post("/auth/request-verification", otpIpRateLimit, requestVerificationOtp);
api.post("/auth/verify", otpIpRateLimit, verifyAccount);
api.post("/auth/login", loginCustomer);
api.post("/auth/refresh", refresh);
api.post("/auth/logout", logout);
api.post("/auth/forgot-password", otpIpRateLimit, forgotPassword);
api.post("/auth/reset-password", otpIpRateLimit, resetPassword);

api.post("/admin/auth/login", loginAdmin);
api.get("/public/plans", listPlans);
api.get("/public/categories", listCategories);
api.get("/public/settings", publicSettings);
api.get("/profiles", authenticateIfPresent, listProfiles);
api.get("/profiles/:id", getProfile);

api.use(authenticate);
api.get("/me", requireUser, getMe);
api.put("/me/profile", requireUser, updateMyProfile);
api.post("/me/profile/photos", requireUser, upload.single("photo"), uploadMyPhoto);
api.delete("/me/account", requireUser, requestAccountDeletion);
api.get("/me/membership", requireUser, myMembership);
api.post("/me/blocks", requireUser, blockUser);
api.delete("/me/blocks/:userId", requireUser, unblockUser);

api.post("/friendship-requests", requireUser, sendFriendRequest);
api.get("/friendship-requests", requireUser, listFriendRequests);
api.patch("/friendship-requests/:id", requireUser, respondFriendRequest);
api.get("/notifications", requireUser, listNotifications);
api.patch("/notifications/:id/read", requireUser, markNotificationRead);
api.post("/support-tickets", requireUser, createSupportTicket);
api.get("/support-tickets", requireUser, listMyTickets);
api.post("/reports", requireUser, reportUser);

api.get("/admin/reports", requireAdmin("SUPER_ADMIN", "MANAGER", "SUPPORT"), asyncHandler(async (req, res) => { const { page, limit, skip } = getPagination(req.query); const [items, total] = await Promise.all([Report.find().populate("reporter reportedUser", "fullName email").sort({ createdAt: -1 }).skip(skip).limit(limit), Report.countDocuments()]); paged(res, items, total, page, limit); }));
api.get("/admin/support-tickets", requireAdmin("SUPER_ADMIN", "MANAGER", "SUPPORT"), asyncHandler(async (req, res) => { const { page, limit, skip } = getPagination(req.query); const [items, total] = await Promise.all([SupportTicket.find().populate("user", "fullName email").sort({ createdAt: -1 }).skip(skip).limit(limit), SupportTicket.countDocuments()]); paged(res, items, total, page, limit); }));
