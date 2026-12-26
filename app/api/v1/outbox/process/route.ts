import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { getStellarConfig, processPendingAnchors } from "@/lib/stellar";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";

export async function POST(req: Request) {
  try {
    const admin = await requireUser(["ADMIN"]);
    const result = await processPendingAnchors(20);
    const cfg = getStellarConfig();

    await writeAuditLog({
      actorUserId: admin.id,
      action: "OUTBOX_PROCESSED",
      targetType: "ChainAnchor",
      targetId: cfg.contractId || "unconfigured",
      req,
      metadata: result,
    });

    return NextResponse.json({
      ...result,
      network: cfg.network,
      contractId: cfg.contractId || null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
