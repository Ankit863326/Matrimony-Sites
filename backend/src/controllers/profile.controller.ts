import type { Request, Response } from "express";
import { Types } from "mongoose";
import { z } from "zod";
import { Profile, User } from "../models/index.js";
import { audit } from "../services/audit.service.js";
import { uploadProfileImage } from "../services/media.service.js";
import { AppError, asyncHandler, getPagination, paged } from "../utils/http.js";
import { calculateAge } from "../utils/security.js";

const profileInput = z.object({
  displayName: z.string().trim().min(2).max(60), gender: z.enum(["WOMAN", "MAN", "NON_BINARY", "PREFER_NOT_TO_SAY"]), city: z.string().trim().min(2).max(80), state: z.string().trim().max(80).optional(), country: z.string().trim().min(2).max(80).default("India"), bio: z.string().trim().max(600).default(""),
  interests: z.array(z.string().trim().min(1).max(40)).max(12).default([]), languages: z.array(z.string().trim().min(1).max(40)).max(8).default([]),
  preferences: z.object({ categories: z.array(z.string().trim().max(60)).max(10).default([]), ageMin: z.number().int().min(18).max(100).default(18), ageMax: z.number().int().min(18).max(100).default(80), locations: z.array(z.string().trim().max(80)).max(10).default([]), connectionScope: z.enum(["DOMESTIC", "INTERNATIONAL", "BOTH"]).default("BOTH") }).default({}),
  privacy: z.object({ showProfile: z.boolean().default(true), showCity: z.boolean().default(true), showLastActive: z.boolean().default(true), allowFriendRequests: z.boolean().default(true) }).default({}),
}).refine((value) => value.preferences.ageMin <= value.preferences.ageMax, { message: "Minimum age must not exceed maximum age.", path: ["preferences", "ageMin"] });

function publicProfile(profile: any): Record<string, unknown> {
  const p = profile.toObject ? profile.toObject() : profile;
  const user = p.user && typeof p.user === "object" ? p.user : undefined;
  const privacy = p.privacy || {};
  return { id: String(p._id), displayName: p.displayName.trim().split(/\s+/)[0], gender: p.gender, city: privacy.showCity ? p.city : undefined, state: privacy.showCity ? p.state : undefined, country: p.country, bio: p.bio, interests: p.interests, languages: p.languages, photos: p.photos, preferences: { connectionScope: p.preferences?.connectionScope }, verification: p.verification, lastActiveAt: privacy.showLastActive ? p.lastActiveAt : undefined, age: user?.dateOfBirth ? calculateAge(new Date(user.dateOfBirth)) : undefined, userId: user?._id ? String(user._id) : undefined };
}

async function excludedProfileUserIds(viewerId?: Types.ObjectId): Promise<string[]> {
  const [inactiveUserIds, viewer, blockedViewerIds] = await Promise.all([
    User.distinct("_id", { status: { $ne: "ACTIVE" } }),
    viewerId ? User.findById(viewerId).select("blockedUsers") : Promise.resolve(null),
    viewerId ? User.distinct("_id", { blockedUsers: viewerId }) : Promise.resolve([]),
  ]);
  const excluded = new Set<string>();
  for (const id of inactiveUserIds) excluded.add(String(id));
  if (viewerId) excluded.add(viewerId.toString());
  for (const id of viewer?.blockedUsers ?? []) excluded.add(String(id));
  for (const id of blockedViewerIds) excluded.add(String(id));
  return [...excluded];
}

export const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId).select("fullName email mobile dateOfBirth isEmailVerified isMobileVerified status createdAt"); if (!user) throw new AppError(404, "Account not found.", "ACCOUNT_NOT_FOUND");
  const profile = await Profile.findOne({ user: req.userId }); res.json({ user, profile });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const input = profileInput.parse(req.body); const profile = await Profile.findOneAndUpdate({ user: req.userId }, { $set: { ...input, status: input.privacy.showProfile ? "ACTIVE" : "HIDDEN", lastActiveAt: new Date() }, $setOnInsert: { user: req.userId } }, { new: true, upsert: true, runValidators: true });
  await audit({ actorType: "USER", actor: req.userId, action: "UPSERT_PROFILE", entityType: "Profile", entityId: profile._id, ip: req.ip }); res.json({ profile });
});

export const uploadMyPhoto = asyncHandler(async (req: Request, res: Response) => {
  if (!req.file) throw new AppError(422, "Choose an image to upload.", "IMAGE_REQUIRED");
  const profile = await Profile.findOne({ user: req.userId }); if (!profile) throw new AppError(404, "Create your profile before uploading photos.", "PROFILE_NOT_FOUND");
  if (profile.photos.length >= 6) throw new AppError(422, "At most six photos are allowed.", "PHOTO_LIMIT");
  const image = await uploadProfileImage(req.file); profile.photos.push({ ...image, isPrimary: profile.photos.length === 0 }); await profile.save();
  await audit({ actorType: "USER", actor: req.userId, action: "UPLOAD_PHOTO", entityType: "Profile", entityId: profile._id, ip: req.ip }); res.status(201).json({ photos: profile.photos });
});

export const listProfiles = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query); const gender = typeof req.query.gender === "string" ? req.query.gender : undefined; const city = typeof req.query.city === "string" ? req.query.city : undefined; const scope = typeof req.query.scope === "string" ? req.query.scope : undefined; const interest = typeof req.query.interest === "string" ? req.query.interest : undefined; const search = typeof req.query.q === "string" ? req.query.q : undefined;
  const excludedUsers = await excludedProfileUserIds(req.userId);
  const filter: Record<string, unknown> = { status: "ACTIVE", "privacy.showProfile": { $ne: false }, user: { $nin: excludedUsers } }; if (gender) filter.gender = gender; if (city) { filter.city = new RegExp(`^${city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"); filter["privacy.showCity"] = { $ne: false }; } if (scope && ["DOMESTIC", "INTERNATIONAL", "BOTH"].includes(scope)) filter["preferences.connectionScope"] = { $in: [scope, "BOTH"] }; if (interest) filter.interests = new RegExp(`^${interest.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"); if (search) filter.$text = { $search: search };
  const [profiles, total] = await Promise.all([Profile.find(filter).populate("user", "dateOfBirth").sort(search ? { score: { $meta: "textScore" } } : { createdAt: -1 }).skip(skip).limit(limit), Profile.countDocuments(filter)]);
  paged(res, profiles.map(publicProfile), total, page, limit);
});

export const getProfile = asyncHandler(async (req, res) => {
  const excludedUsers = await excludedProfileUserIds(req.userId);
  const profile = await Profile.findOne({
    _id: req.params.id,
    status: "ACTIVE",
    "privacy.showProfile": { $ne: false },
    user: { $nin: excludedUsers },
  }).populate("user", "dateOfBirth");
  if (!profile) throw new AppError(404, "Profile not found.", "PROFILE_NOT_FOUND");
  res.json({ profile: publicProfile(profile) });
});
