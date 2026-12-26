import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import {
  transferInitiateSchema,
  transferRespondSchema,
} from "@/lib/validation";
import { appendDeviceEvent } from "@/lib/events";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { processPendingAnchors } from "@/lib/stellar";

export async function POST(
  req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    const user = await requireUser();
    const { recheckId } = await context.params;

    const device = await prisma.device.findUnique({
      where: { recheckId: recheckId.trim().toUpperCase() },
    });
    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device passport not found.");
    }
    if (device.ownerUserId !== user.id && user.role !== "ADMIN") {
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Only the current passport holder can initiate a control transfer."
      );
    }

    const body = await req.json();
    const parsed = transferInitiateSchema.parse(body);
    const toEmail = parsed.toEmail.toLowerCase();

    const recipientUser = await prisma.user.findUnique({
      where: { email: toEmail },
      select: { id: true },
    });

    const created = await prisma.$transaction(async (tx) => {
      const { event, anchor } = await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "TRANSFER_INITIATED",
        provenanceLabel: "SELLER_DECLARED",
        actorUserId: user.id,
        data: {
          transferType: parsed.transferType,
          sellerAttestation: parsed.sellerAttestation,
          disclaimer:
            "Recorded passport control transfer; does not independently constitute legal title.",
        },
      });

      const transfer = await tx.transferRecord.create({
        data: {
          deviceId: device.id,
          eventId: event.id,
          fromUserId: user.id,
          toEmail,
          toUserId: recipientUser?.id ?? null,
          transferType: parsed.transferType,
          sellerAttestation: parsed.sellerAttestation,
          status: "PENDING_ACCEPTANCE",
        },
      });

      return { transfer, event, anchor };
    }, { maxWait: 10000, timeout: 20000 });

    await writeAuditLog({
      actorUserId: user.id,
      action: "TRANSFER_INITIATED",
      targetType: "Device",
      targetId: device.recheckId,
      req,
      metadata: {
        transferId: created.transfer.id,
        transferType: parsed.transferType,
      },
    });

    void processPendingAnchors(3).catch(() => {});

    return NextResponse.json(
      {
        transfer: created.transfer,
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
    const user = await requireUser();
    const { recheckId } = await context.params;
    const body = await req.json();
    const transferId = typeof body.transferId === "string" ? body.transferId : "";
    if (!transferId) {
      throw new HttpError(400, "MISSING_TRANSFER_ID", "transferId is required.");
    }
    const parsed = transferRespondSchema.parse(body);

    const device = await prisma.device.findUnique({
      where: { recheckId: recheckId.trim().toUpperCase() },
    });
    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device not found.");
    }

    const transfer = await prisma.transferRecord.findUnique({
      where: { id: transferId },
    });
    if (!transfer || transfer.deviceId !== device.id) {
      throw new HttpError(404, "NOT_FOUND", "Transfer record not found.");
    }
    if (transfer.status !== "PENDING_ACCEPTANCE") {
      throw new HttpError(409, "TRANSFER_CLOSED", "Transfer is already closed.");
    }

    if (parsed.action === "CANCEL") {
      if (transfer.fromUserId !== user.id && user.role !== "ADMIN") {
        throw new HttpError(403, "FORBIDDEN", "Only the initiator can cancel.");
      }
      const updated = await prisma.transferRecord.update({
        where: { id: transfer.id },
        data: { status: "CANCELLED" },
      });
      await writeAuditLog({
        actorUserId: user.id,
        action: "TRANSFER_CANCELLED",
        targetType: "Device",
        targetId: device.recheckId,
        req,
        metadata: { transferId: transfer.id },
      });
      return NextResponse.json({ transfer: updated });
    }

    // ACCEPT
    const isRecipient =
      transfer.toEmail.toLowerCase() === user.email.toLowerCase() ||
      transfer.toUserId === user.id;
    if (!isRecipient && user.role !== "ADMIN") {
      throw new HttpError(
        403,
        "FORBIDDEN",
        "Only the designated transfer recipient can accept control of this passport."
      );
    }

    const buyerAttestation =
      parsed.buyerAttestation?.trim() ||
      "Recipient confirmed physical receipt and passport handover.";

    const completed = await prisma.$transaction(async (tx) => {
      const { event } = await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "TRANSFER_ACCEPTED",
        provenanceLabel: "SELLER_DECLARED",
        actorUserId: user.id,
        data: {
          transferId: transfer.id,
          transferType: transfer.transferType,
          buyerAttestation,
          disclaimer:
            "Recorded control transfer attested by sender and recipient; does not guarantee legal title.",
        },
      });

      const updatedTransfer = await tx.transferRecord.update({
        where: { id: transfer.id },
        data: {
          status: "COMPLETED",
          toUserId: user.id,
          buyerAttestation,
          completedAt: new Date(),
        },
      });

      await tx.device.update({
        where: { id: device.id },
        data: { ownerUserId: user.id },
      });

      return { updatedTransfer, event };
    }, { maxWait: 10000, timeout: 20000 });

    await writeAuditLog({
      actorUserId: user.id,
      action: "TRANSFER_ACCEPTED",
      targetType: "Device",
      targetId: device.recheckId,
      req,
      metadata: { transferId: transfer.id },
    });

    void processPendingAnchors(3).catch(() => {});

    return NextResponse.json({
      transfer: completed.updatedTransfer,
      eventDigest: completed.event.payloadDigest,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
