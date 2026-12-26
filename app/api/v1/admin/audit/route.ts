import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";
import { getStellarConfig } from "@/lib/stellar";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const [logs, anchors] = await Promise.all([
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          actor: { select: { fullName: true, email: true, role: true } },
        },
        take: 100,
      }),
      prisma.chainAnchor.findMany({
        orderBy: { createdAt: "desc" },
        include: {
          device: { select: { recheckId: true, make: true, model: true } },
          deviceEvent: { select: { sequenceNumber: true, eventType: true } },
        },
        take: 60,
      }),
    ]);

    const cfg = getStellarConfig();
    return NextResponse.json({
      logs,
      anchors,
      stellar: {
        network: cfg.network,
        contractId: cfg.contractId || null,
        isWriteConfigured: cfg.isWriteConfigured,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
