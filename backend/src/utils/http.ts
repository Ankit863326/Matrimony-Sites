import type { NextFunction, Request, Response } from "express";

export class AppError extends Error {
  constructor(public status: number, message: string, public code = "REQUEST_FAILED", public details?: Record<string, unknown>) { super(message); }
}

export const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction): void => { void fn(req, res, next).catch(next); };

export function getPagination(query: Record<string, unknown>): { page: number; limit: number; skip: number } {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(query.limit) || 12));
  return { page, limit, skip: (page - 1) * limit };
}

export function paged<T>(res: Response, items: T[], total: number, page: number, limit: number): Response {
  return res.json({ data: items, meta: { page, limit, total, pages: Math.ceil(total / limit) } });
}
