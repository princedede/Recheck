import type { AuditOutcome, Prisma } from "@prisma/client";
import { prisma } from "./prisma";

export async function writeAuditLog(params: {
  actorUserId?: string | null;
  action: string;
  targetType: string;
  targetId: string;
  outcome?: AuditOutcome;
  req?: Request;
  metadata?: Record<string, unknown>;
}) {
  try {
    const ipAddress =
      params.req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      params.req?.headers.get("x-real-ip") ||
      null;
    const userAgent = params.req?.headers.get("user-agent")?.slice(0, 250) || null;

    await prisma.auditLog.create({
      data: {
        actorUserId: params.actorUserId ?? null,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        outcome: params.outcome ?? "SUCCESS",
        ipAddress,
        userAgent,
        metadata: (params.metadata ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    console.error("[ReCheck AuditLog] Failed to record audit log:", err);
  }
}
