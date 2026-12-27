import mongoose from "mongoose";
import { z } from "zod";
import { Category, Membership, MembershipPlan, WebsiteSettings } from "../models/index.js";
import { asyncHandler } from "../utils/http.js";

export const health = (_req: unknown, res: any): void => {
  const state = mongoose.connection.readyState;
  const databaseStatus = ["disconnected", "connected", "connecting", "disconnecting"][state] ?? "unknown";
  res.json({
    status: "ok",
    service: "lovely-friendship-club-api",
    timestamp: new Date().toISOString(),
    database: { status: databaseStatus, connected: state === 1 },
  });
};
export const listPlans = asyncHandler(async (_req, res) => { const plans = await MembershipPlan.find({ active: true }).sort({ sortOrder: 1, price: 1 }); res.json({ data: plans }); });
export const listCategories = asyncHandler(async (req, res) => { const scope = z.enum(["DOMESTIC", "INTERNATIONAL"]).optional().parse(req.query.scope); const filter: Record<string, unknown> = { active: true }; if (scope) filter.scope = { $in: [scope, "BOTH"] }; const categories = await Category.find(filter).sort({ name: 1 }); res.json({ data: categories }); });
export const publicSettings = asyncHandler(async (_req, res) => { const settings = await WebsiteSettings.findOne({ key: "default" }); res.json({ data: { siteName: settings?.siteName || "Lovely Friendship Club", supportWhatsapp: settings?.supportWhatsapp, meetingFee: settings?.onboarding?.meetingFee ?? 499, maintenanceMode: settings?.maintenanceMode || false } }); });
export const myMembership = asyncHandler(async (req, res) => { const membership = await Membership.findOne({ user: req.userId, status: "ACTIVE", expiresAt: { $gt: new Date() } }).populate("plan").sort({ expiresAt: -1 }); res.json({ membership, isActive: Boolean(membership), expiresAt: membership?.expiresAt || null }); });
