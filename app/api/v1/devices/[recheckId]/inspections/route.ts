import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { submitInspectionSchema } from "@/lib/validation";
import {
  deriveInspectionOutcome,
  deriveRecordStateFromOutcome,
} from "@/lib/checklist";
import { appendDeviceEvent } from "@/lib/events";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { processPendingAnchors } from "@/lib/stellar";

export async function GET(
  _req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    await requireUser();
    const { recheckId } = await context.params;
    const device = await prisma.device.findUnique({
      where: { recheckId: recheckId.trim().toUpperCase() },
      include: {
        inspections: {
          orderBy: { inspectedAt: "desc" },
          include: {
            items: true,
            issuer: {
              select: {
                id: true,
                issuerCode: true,
                displayName: true,
                issuerType: true,
                status: true,
              },
            },
          },
        },
      },
    });

    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device not found.");
    }

    return NextResponse.json({ inspections: device.inspections });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    const user = await requireUser(["TECHNICIAN", "RETAILER", "ADMIN"]);
    const activeIssuer = user.issuers.find((i) => i.status === "ACTIVE");
    if (!activeIssuer) {
      throw new HttpError(
        403,
        "ISSUER_NOT_APPROVED",
        "Only an approved, active issuer (technician or certified retailer) can sign inspection reports."
      );
    }

    const { recheckId } = await context.params;
    const device = await prisma.device.findUnique({
      where: { recheckId: recheckId.trim().toUpperCase() },
    });

    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device passport not found.");
    }
    if (device.recordState === "REVOKED") {
      throw new HttpError(
        409,
        "DEVICE_REVOKED",
        "Cannot append an inspection to a revoked device record."
      );
    }

    const body = await req.json();
    const parsed = submitInspectionSchema.parse(body);

    const overallOutcome = deriveInspectionOutcome(
      parsed.items.map((i) => i.result)
    );
    const provenanceLabel =
      activeIssuer.issuerType === "TECHNICIAN"
        ? "INDEPENDENT_INSPECTION"
        : "RETAILER_CERTIFIED";

    const allEvidenceIds = Array.from(
      new Set(parsed.items.flatMap((i) => i.evidenceIds))
    );

    const created = await prisma.$transaction(async (tx) => {
      const { event, anchor, payloadDigest, signatureHex } =
        await appendDeviceEvent({
          tx,
          deviceId: device.id,
          recheckId: device.recheckId,
          eventType: "INSPECTED",
          provenanceLabel,
          actorUserId: user.id,
          issuer: activeIssuer,
          data: {
            checklistVersion: parsed.checklistVersion,
            overallOutcome,
            summaryNotes: parsed.summaryNotes,
            limitations: parsed.limitations,
            items: parsed.items.map((item) => ({
              categoryKey: item.categoryKey,
              label: item.label,
              result: item.result,
              notes: item.notes ?? null,
              evidenceIds: item.evidenceIds,
            })),
          },
        });

      const inspection = await tx.inspection.create({
        data: {
          deviceId: device.id,
          eventId: event.id,
          issuerId: activeIssuer.id,
          checklistVersion: parsed.checklistVersion,
          overallOutcome,
          summaryNotes: parsed.summaryNotes,
          limitations: parsed.limitations,
          reportDigest: payloadDigest,
          signatureHex: signatureHex || "",
          issuerPublicKeyHex: activeIssuer.publicKeyHex,
          items: {
            create: parsed.items.map((item) => ({
              categoryKey: item.categoryKey,
              label: item.label,
              description: item.description,
              result: item.result,
              notes: item.notes || null,
              evidenceIds: item.evidenceIds,
            })),
          },
        },
        include: { items: true },
      });

      if (allEvidenceIds.length > 0) {
        await tx.evidenceObject.updateMany({
          where: {
            id: { in: allEvidenceIds },
            deviceId: device.id,
          },
          data: { inspectionId: inspection.id },
        });
      }

      // Preserve DISPUTED state if an open dispute exists
      if (device.recordState !== "DISPUTED") {
        await tx.device.update({
          where: { id: device.id },
          data: {
            recordState: deriveRecordStateFromOutcome(overallOutcome),
          },
        });
      }

      return { inspection, event, anchor };
    }, { maxWait: 10000, timeout: 20000 });

    await writeAuditLog({
      actorUserId: user.id,
      action: "INSPECTION_SUBMITTED",
      targetType: "Device",
      targetId: device.recheckId,
      req,
      metadata: {
        inspectionId: created.inspection.id,
        issuerCode: activeIssuer.issuerCode,
        overallOutcome,
        reportDigest: created.inspection.reportDigest,
      },
    });

    void processPendingAnchors(3).catch(() => {});

    return NextResponse.json(
      {
        inspection: created.inspection,
        eventDigest: created.event.payloadDigest,
        signatureHex: created.event.signatureHex,
        anchorStatus: created.anchor.status,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
