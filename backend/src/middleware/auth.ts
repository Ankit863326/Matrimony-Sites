import type { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { verifyAccessToken } from "../utils/security.js";
import { AppError } from "../utils/http.js";

export function authenticate(req: Request, _res: Response, next: NextFunction): void {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return next(new AppError(401, "Authentication is required.", "UNAUTHENTICATED"));
  attachPrincipal(req, token, next);
}

export function authenticateIfPresent(req: Request, _res: Response, next: NextFunction): void {
  const token = req.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return next();
  attachPrincipal(req, token, next);
}

function attachPrincipal(req: Request, token: string, next: NextFunction): void {
  try {
    const payload = verifyAccessToken(token);
    if (payload.actor === "user") req.userId = new Types.ObjectId(payload.sub);
    else { req.adminId = new Types.ObjectId(payload.sub); req.adminRole = payload.role; }
    next();
  } catch { next(new AppError(401, "Your session has expired. Please sign in again.", "INVALID_TOKEN")); }
}

export function requireUser(req: Request, _res: Response, next: NextFunction): void {
  if (!req.userId) return next(new AppError(403, "Customer access is required.", "FORBIDDEN"));
  next();
}

export function requireAdmin(...roles: Array<"SUPER_ADMIN" | "MANAGER" | "SUPPORT">) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.adminId || !req.adminRole || !roles.includes(req.adminRole)) return next(new AppError(403, "Staff permission is required.", "FORBIDDEN"));
    next();
  };
}
