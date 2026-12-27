import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { AppError } from "../utils/http.js";

export function notFound(req: Request, _res: Response, next: NextFunction): void { next(new AppError(404, `Route ${req.method} ${req.originalUrl} was not found.`, "NOT_FOUND")); }
export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  void _next;
  if (error instanceof ZodError) { res.status(422).json({ error: error.issues[0]?.message || "Please check your entries.", code: "VALIDATION_ERROR", details: error.flatten() }); return; }
  if ((error as { code?: number }).code === 11000) { res.status(409).json({ error: "A record with that value already exists.", code: "DUPLICATE" }); return; }
  const errorName = typeof error === "object" && error !== null && "name" in error ? String(error.name) : "";
  if (["MongooseServerSelectionError", "MongoServerSelectionError", "MongoNetworkError"].includes(errorName)) {
    console.error(`Database unavailable (${errorName}).`);
    res.status(503).json({ error: "The database is unavailable. Please try again later.", code: "DATABASE_UNAVAILABLE" });
    return;
  }
  const known = error instanceof AppError;
  const status = known ? error.status : 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ error: known ? error.message : "An unexpected error occurred.", code: known ? error.code : "INTERNAL_ERROR" });
}
