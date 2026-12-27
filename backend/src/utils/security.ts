import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { AppError } from "./http.js";

type TokenPayload = { sub: string; actor: "user" | "admin"; role?: "SUPER_ADMIN" | "MANAGER" | "SUPPORT" };
const accessLifetime = "15m";
const refreshLifetime = 30 * 24 * 60 * 60 * 1000;

export const hashSecret = async (value: string): Promise<string> => bcrypt.hash(value, 12);
export const verifySecret = async (value: string, hash: string): Promise<boolean> => bcrypt.compare(value, hash);
export const createOtp = (): string => crypto.randomInt(100000, 1_000_000).toString();
export const sha256 = (value: string): string => crypto.createHash("sha256").update(value).digest("hex");
export const makeCsrfToken = (): string => crypto.randomBytes(32).toString("hex");

export function signAccessToken(payload: TokenPayload): string { return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: accessLifetime }); }
export function signRefreshToken(payload: TokenPayload): string { return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: "30d" }); }
export function verifyAccessToken(token: string): TokenPayload { return jwt.verify(token, env.JWT_ACCESS_SECRET) as TokenPayload; }
export function verifyRefreshToken(token: string): TokenPayload { return jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload; }
export const refreshExpiry = (): Date => new Date(Date.now() + refreshLifetime);

export function calculateAge(dateOfBirth: Date): number {
  const now = new Date();
  let age = now.getUTCFullYear() - dateOfBirth.getUTCFullYear();
  const month = now.getUTCMonth() - dateOfBirth.getUTCMonth();
  if (month < 0 || (month === 0 && now.getUTCDate() < dateOfBirth.getUTCDate())) age--;
  return age;
}

export function requireAdult(dateOfBirth: Date): void {
  if (Number.isNaN(dateOfBirth.valueOf()) || calculateAge(dateOfBirth) < 18) throw new AppError(422, "You must be 18 or older to join.", "ADULTS_ONLY");
}

export const cookieOptions = { httpOnly: true, secure: env.NODE_ENV === "production", sameSite: "lax" as const, path: "/api/v1/auth", ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}) };
