import { AuditLog, Notification } from "../models/index.js";

export async function audit(input: { actorType: "USER" | "ADMIN" | "SYSTEM"; actor?: unknown; action: string; entityType: string; entityId?: unknown; ip?: string; metadata?: unknown }): Promise<void> {
  await AuditLog.create(input);
}

export async function notify(user: unknown, type: string, title: string, body?: string, data?: unknown): Promise<void> {
  await Notification.create({ user, type, title, body, data });
}
