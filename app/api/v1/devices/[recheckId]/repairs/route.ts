import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { repairRecordSchema } from "@/lib/validation";
import { appendDeviceEvent } from "@/lib/events";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { processPendingAnchors } from "@/lib/stellar";

export async function POST(
  req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    const user = await requireUser(["SELLER", "RETAILER", "TECHNICIAN", "ADMIN"]);
    const { recheckId } = await context.params;

    const device = await prisma.device.findUnique({
      where: { recheckId: recheckId.trim().toUpperCase() },
    });
    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device passport not found.");
    }

    // Sellers can only log repairs on devices they currently hold
    if (user.role === "SELLER" && device.ownerUserId !== user.id) {
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Only the device holder, an approved technician/retailer, or an admin can log repairs."
      );
    }

    const body = await req.json();
    const parsed = repairRecordSchema.parse(body);

    const activeIssuer = user.issuers.find((i) => i.status === "ACTIVE") ?? null;
    const provenanceLabel = activeIssuer
      ? activeIssuer.issuerType === "TECHNICIAN"
        ? "INDEPENDENT_INSPECTION"
        : "RETAILER_CERTIFIED"
      : "SELLER_DECLARED";

    const created = await prisma.$transaction(async (tx) => {
      const { event, anchor } = await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "REPAIR_LOGGED",
        provenanceLabel,
        actorUserId: user.id,
        issuer: activeIssuer,
        data: {
          serviceProviderName: parsed.serviceProviderName,
          workSummary: parsed.workSummary,
          partsReplaced: parsed.partsReplaced || null,
          warrantyDays: parsed.warrantyDays ?? null,
          repairedAt: parsed.repairedAt || new Date().toISOString(),
        },
      });

      const repair = await tx.repairRecord.create({
        data: {
          deviceId: device.id,
          eventId: event.id,
          issuerId: activeIssuer?.id ?? null,
          serviceProviderName: parsed.serviceProviderName,
          workSummary: parsed.workSummary,
          partsReplaced: parsed.partsReplaced || null,
          warrantyDays: parsed.warrantyDays ?? null,
          repairedAt: parsed.repairedAt ? new Date(parsed.repairedAt) : new Date(),
        },
      });

      return { repair, event, anchor };
    }, { maxWait: 10000, timeout: 20000 });

    await writeAuditLog({
      actorUserId: user.id,
      action: "REPAIR_LOGGED",
      targetType: "Device",
      targetId: device.recheckId,
      req,
      metadata: {
        repairId: created.repair.id,
        serviceProviderName: parsed.serviceProviderName,
      },
    });

    void processPendingAnchors(3).catch(() => {});

    return NextResponse.json(
      {
        repair: created.repair,
        eventDigest: created.event.payloadDigest,
        anchorStatus: created.anchor.status,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
