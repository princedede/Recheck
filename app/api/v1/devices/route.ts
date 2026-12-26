import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { registerDeviceSchema } from "@/lib/validation";
import {
  encryptSecret,
  generateRecheckId,
  hmacFingerprint,
  maskIdentifierLastFour,
  normalizeIdentifier,
} from "@/lib/crypto";
import { appendDeviceEvent } from "@/lib/events";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { processPendingAnchors } from "@/lib/stellar";

export async function GET() {
  try {
    const user = await requireUser();

    const where =
      user.role === "ADMIN" || user.role === "TECHNICIAN"
        ? {}
        : {
            OR: [
              { ownerUserId: user.id },
              {
                transfers: {
                  some: { toEmail: user.email.toLowerCase() },
                },
              },
            ],
          };

    const devices = await prisma.device.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        owner: { select: { id: true, fullName: true, email: true, role: true } },
        organization: { select: { id: true, name: true } },
        identifiers: {
          select: { id: true, identifierType: true, lastFourHint: true },
        },
        inspections: {
          orderBy: { inspectedAt: "desc" },
          take: 1,
          select: {
            id: true,
            overallOutcome: true,
            inspectedAt: true,
            issuer: { select: { displayName: true, issuerCode: true, status: true } },
          },
        },
        transfers: {
          where: { status: "PENDING_ACCEPTANCE" },
          select: {
            id: true,
            toEmail: true,
            transferType: true,
            sellerAttestation: true,
            status: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            events: true,
            inspections: true,
            repairs: true,
            disputes: { where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } },
          },
        },
      },
      take: 100,
    });

    return NextResponse.json({ devices });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser(["SELLER", "RETAILER", "ADMIN"]);
    const body = await req.json();
    const parsed = registerDeviceSchema.parse(body);

    const identifiersToCreate: Array<{
      identifierType: "IMEI" | "SERIAL";
      raw: string;
      hmac: string;
      encrypted: string;
      lastFourHint: string;
    }> = [];

    if (parsed.imei && parsed.imei.trim()) {
      const normalized = normalizeIdentifier(parsed.imei);
      identifiersToCreate.push({
        identifierType: "IMEI",
        raw: normalized,
        hmac: hmacFingerprint(normalized, "IMEI"),
        encrypted: encryptSecret(normalized),
        lastFourHint: maskIdentifierLastFour(normalized),
      });
    }

    if (parsed.serialNumber && parsed.serialNumber.trim()) {
      const normalized = normalizeIdentifier(parsed.serialNumber);
      identifiersToCreate.push({
        identifierType: "SERIAL",
        raw: normalized,
        hmac: hmacFingerprint(normalized, "SERIAL"),
        encrypted: encryptSecret(normalized),
        lastFourHint: maskIdentifierLastFour(normalized),
      });
    }

    // Duplicate check via keyed HMAC fingerprint (never plain hash)
    for (const ident of identifiersToCreate) {
      const dup = await prisma.deviceIdentifier.findUnique({
        where: {
          identifierType_hmacFingerprint: {
            identifierType: ident.identifierType,
            hmacFingerprint: ident.hmac,
          },
        },
        include: { device: { select: { recheckId: true } } },
      });
      if (dup) {
        throw new HttpError(
          409,
          "DUPLICATE_IDENTIFIER",
          `A device with this ${ident.identifierType} is already registered under passport ${dup.device.recheckId}.`
        );
      }
    }

    const activeRetailerIssuer =
      user.role === "RETAILER"
        ? user.issuers.find(
            (i) => i.issuerType === "RETAILER" && i.status === "ACTIVE"
          ) ?? null
        : null;

    const orgId = user.memberships[0]?.organizationId ?? null;
    const provenanceLabel = activeRetailerIssuer
      ? "RETAILER_CERTIFIED"
      : "SELLER_DECLARED";

    const recheckId = generateRecheckId();

    const result = await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({
        data: {
          recheckId,
          make: parsed.make,
          model: parsed.model,
          variant: parsed.variant || null,
          storageGb: parsed.storageGb ?? null,
          color: parsed.color || null,
          releaseYear: parsed.releaseYear ?? null,
          declaredCondition: parsed.declaredCondition,
          declaredNotes: parsed.declaredNotes || null,
          provenanceLabel,
          recordState: "DECLARED",
          ownerUserId: user.id,
          organizationId: orgId,
        },
      });

      if (identifiersToCreate.length > 0) {
        await tx.deviceIdentifier.createMany({
          data: identifiersToCreate.map((i) => ({
            deviceId: device.id,
            identifierType: i.identifierType,
            encryptedValue: i.encrypted,
            hmacFingerprint: i.hmac,
            lastFourHint: i.lastFourHint,
          })),
        });
      }

      const { event, anchor } = await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "REGISTERED",
        provenanceLabel,
        actorUserId: user.id,
        issuer: activeRetailerIssuer,
        data: {
          make: device.make,
          model: device.model,
          variant: device.variant,
          storageGb: device.storageGb,
          color: device.color,
          releaseYear: device.releaseYear,
          declaredCondition: device.declaredCondition,
          declaredNotes: device.declaredNotes,
          identifierTypesRecorded: identifiersToCreate.map((i) => i.identifierType),
        },
      });

      return { device, event, anchor };
    }, { maxWait: 10000, timeout: 20000 });

    await writeAuditLog({
      actorUserId: user.id,
      action: "DEVICE_REGISTERED",
      targetType: "Device",
      targetId: result.device.recheckId,
      req,
      metadata: {
        provenanceLabel,
        identifierCount: identifiersToCreate.length,
        eventDigest: result.event.payloadDigest,
      },
    });

    // Best-effort non-blocking outbox flush if Stellar is configured
    void processPendingAnchors(3).catch(() => {});

    return NextResponse.json(
      {
        device: result.device,
        recheckId: result.device.recheckId,
        eventDigest: result.event.payloadDigest,
        anchorStatus: result.anchor.status,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
