import type { NextFunction, Request, Response } from "express";
import xss from "xss";
import { AppError } from "../utils/http.js";

const dangerousKeys = new Set(["__proto__", "prototype", "constructor"]);
function clean(value: unknown): unknown {
  if (typeof value === "string") return xss(value, { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ["script", "style"] });
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith("$") || key.includes(".") || dangerousKeys.has(key)) continue;
      output[key] = clean(nested);
    }
    return output;
  }
  return value;
}

export function sanitiseInput(req: Request, _res: Response, next: NextFunction): void {
  if (req.body) req.body = clean(req.body);
  if (req.query) Object.assign(req.query, clean(req.query));
  next();
}

export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const header = req.get("x-csrf-token");
  if (!header || header !== req.cookies?.csrfToken) return next(new AppError(403, "Invalid CSRF token.", "CSRF_INVALID"));
  next();
}
