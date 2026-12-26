import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, requireUser, HttpError } from "@/lib/auth";
import { disputeCreateSchema, disputeResolveSchema } from "@/lib/validation";
import { appendDeviceEvent } from "@/lib/events";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { processPendingAnchors } from "@/lib/stellar";

export async function POST(
  req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`dispute:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many dispute submissions. Please wait a minute." },
        { status: 429 }
      );
    }

    const sessionUser = await getSessionUser();
    const { recheckId } = await context.params;
    const device = await prisma.device.findUnique({
      where: { recheckId: recheckId.trim().toUpperCase() },
    });
    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device passport not found.");
    }

    const body = await req.json();
    const parsed = disputeCreateSchema.parse(body);

    const reporterEmail = (
      sessionUser?.email ||
      parsed.reporterEmail ||
      ""
    )
      .trim()
      .toLowerCase();

    if (!reporterEmail) {
      throw new HttpError(
        400,
        "EMAIL_REQUIRED",
        "Please sign in or provide a contact email so reviewers can follow up."
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      const dispute = await tx.dispute.create({
        data: {
          deviceId: device.id,
          targetEventId: parsed.targetEventId || null,
          raisedByUserId: sessionUser?.id ?? null,
          reporterEmail,
          reasonCategory: parsed.reasonCategory,
          description: parsed.description,
          status: "OPEN",
        },
      });

      const { event } = await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "DISPUTE_OPENED",
        provenanceLabel: "SYSTEM_ADMIN",
        actorUserId: sessionUser?.id ?? null,
        data: {
          disputeId: dispute.id,
          reasonCategory: dispute.reasonCategory,
          targetEventId: dispute.targetEventId,
        },
      });

      if (device.recordState !== "REVOKED") {
        await tx.device.update({
          where: { id: device.id },
          data: { recordState: "DISPUTED" },
        });
      }

      return { dispute, event };
    }, { maxWait: 10000, timeout: 20000 });

    await writeAuditLog({
      actorUserId: sessionUser?.id ?? null,
      action: "DISPUTE_OPENED",
      targetType: "Device",
      targetId: device.recheckId,
      req,
      metadata: {
        disputeId: created.dispute.id,
        reasonCategory: parsed.reasonCategory,
      },
    });

    void processPendingAnchors(3).catch(() => {});

    return NextResponse.json(
      {
        dispute: created.dispute,
        eventDigest: created.event.payloadDigest,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    const admin = await requireUser(["ADMIN"]);
    const { recheckId } = await context.params;
    const body = await req.json();
    const disputeId = typeof body.disputeId === "string" ? body.disputeId : "";
    if (!disputeId) {
      throw new HttpError(400, "MISSING_DISPUTE_ID", "disputeId is required.");
    }
    const parsed = disputeResolveSchema.parse(body);

    const device = await prisma.device.findUnique({
      where: { recheckId: recheckId.trim().toUpperCase() },
      include: {
        inspections: {
          where: { revokedAt: null },
          orderBy: { inspectedAt: "desc" },
          take: 1,
        },
      },
    });
    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device not found.");
    }

    const dispute = await prisma.dispute.findUnique({ where: { id: disputeId } });
    if (!dispute || dispute.deviceId !== device.id) {
      throw new HttpError(404, "NOT_FOUND", "Dispute not found.");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const updatedDispute = await tx.dispute.update({
        where: { id: dispute.id },
        data: {
          status: parsed.status,
          resolutionNotes: parsed.resolutionNotes,
          resolvedById: admin.id,
          resolvedAt:
            parsed.status === "RESOLVED" || parsed.status === "DISMISSED"
              ? new Date()
              : null,
        },
      });

      const eventType = parsed.revokeRecord
        ? "RECORD_REVOKED"
        : "DISPUTE_RESOLVED";

      const { event } = await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType,
        provenanceLabel: "SYSTEM_ADMIN",
        actorUserId: admin.id,
        data: {
          disputeId: dispute.id,
          newStatus: parsed.status,
          resolutionNotes: parsed.resolutionNotes,
          revokeRecord: parsed.revokeRecord,
        },
      });

      // Recompute device recordState based on remaining open disputes or revocation
      const remainingOpen = await tx.dispute.count({
        where: {
          deviceId: device.id,
          status: { in: ["OPEN", "UNDER_REVIEW"] },
        },
      });

      let nextState = device.recordState;
      if (parsed.revokeRecord) {
        nextState = "REVOKED";
      } else if (remainingOpen === 0 && device.recordState === "DISPUTED") {
        const latestInsp = device.inspections[0];
        if (!latestInsp) {
          nextState = "DECLARED";
        } else {
          nextState =
            latestInsp.overallOutcome === "VERIFIED"
              ? "VERIFIED"
              : "PARTIALLY_VERIFIED";
        }
      }

      await tx.device.update({
        where: { id: device.id },
        data: { recordState: nextState },
      });

      return { updatedDispute, event, nextState };
    }, { maxWait: 10000, timeout: 20000 });

    await writeAuditLog({
      actorUserId: admin.id,
      action: parsed.revokeRecord ? "RECORD_REVOKED" : "DISPUTE_UPDATED",
      targetType: "Dispute",
      targetId: dispute.id,
      req,
      metadata: {
        recheckId: device.recheckId,
        status: parsed.status,
        nextState: updated.nextState,
      },
    });

    void processPendingAnchors(3).catch(() => {});

    return NextResponse.json({
      dispute: updated.updatedDispute,
      recordState: updated.nextState,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
