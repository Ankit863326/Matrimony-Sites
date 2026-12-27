import type { Types } from "mongoose";

declare global {
  namespace Express {
    interface Request {
      userId?: Types.ObjectId;
      adminId?: Types.ObjectId;
      adminRole?: "SUPER_ADMIN" | "MANAGER" | "SUPPORT";
    }
  }
}
export {};
