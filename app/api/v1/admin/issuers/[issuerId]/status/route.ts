import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { adminIssuerStatusSchema } from "@/lib/validation";
import { encryptSecret, generateEd25519Keypair } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import {
  getStellarConfig,
  registerIssuerOnChain,
  setIssuerStatusOnChain,
} from "@/lib/stellar";

export async function POST(
  req: Request,
  context: { params: Promise<{ issuerId: string }> }
) {
  try {
    const admin = await requireUser(["ADMIN"]);
    const { issuerId } = await context.params;
    const body = await req.json();
    const parsed = adminIssuerStatusSchema.parse(body);

    const issuer = await prisma.issuer.findUnique({ where: { id: issuerId } });
    if (!issuer) {
      throw new HttpError(404, "NOT_FOUND", "Issuer not found.");
    }

    let onChainTxHash = issuer.onChainTxHash;

    if (parsed.action === "ROTATE_KEY") {
      if (issuer.status !== "ACTIVE") {
        throw new HttpError(
          409,
          "ISSUER_NOT_ACTIVE",
          "Only an active issuer can rotate its signing key."
        );
      }
      const { publicKeyHex, privateKeyPem } = generateEd25519Keypair();
      const updated = await prisma.issuer.update({
        where: { id: issuer.id },
        data: {
          publicKeyHex,
          encryptedPrivateKey: encryptSecret(privateKeyPem),
          keyVersion: { increment: 1 },
        },
      });
      await writeAuditLog({
        actorUserId: admin.id,
        action: "ADMIN_ISSUER_KEY_ROTATED",
        targetType: "Issuer",
        targetId: issuer.issuerCode,
        req,
        metadata: { newKeyVersion: updated.keyVersion },
      });
      return NextResponse.json({
        issuer: {
          id: updated.id,
          issuerCode: updated.issuerCode,
          status: updated.status,
          keyVersion: updated.keyVersion,
          publicKeyHex: updated.publicKeyHex,
        },
      });
    }

    const nextStatus =
      parsed.action === "APPROVE"
        ? "ACTIVE"
        : parsed.action === "SUSPEND"
          ? "SUSPENDED"
          : "REVOKED";

    if (getStellarConfig().isWriteConfigured) {
      try {
        if (!issuer.onChainTxHash && nextStatus === "ACTIVE") {
          const res = await registerIssuerOnChain({
            issuerCode: issuer.issuerCode,
            publicKeyHex: issuer.publicKeyHex,
            issuerType: issuer.issuerType,
          });
          onChainTxHash = res.txHash;
        } else if (issuer.onChainTxHash) {
          const res = await setIssuerStatusOnChain({
            issuerCode: issuer.issuerCode,
            status: nextStatus,
          });
          onChainTxHash = res.txHash;
        }
      } catch (err) {
        console.warn("[Admin] Soroban issuer status sync warning:", err);
      }
    }

    const updated = await prisma.issuer.update({
      where: { id: issuer.id },
      data: {
        status: nextStatus,
        approvedById: nextStatus === "ACTIVE" ? admin.id : issuer.approvedById,
        approvedAt: nextStatus === "ACTIVE" ? new Date() : issuer.approvedAt,
        revokedAt: nextStatus === "REVOKED" ? new Date() : issuer.revokedAt,
        revocationReason:
          nextStatus === "REVOKED" || nextStatus === "SUSPENDED"
            ? parsed.reason || "Administrative action"
            : null,
        onChainTxHash,
      },
    });

    await writeAuditLog({
      actorUserId: admin.id,
      action: `ADMIN_ISSUER_${parsed.action}`,
      targetType: "Issuer",
      targetId: issuer.issuerCode,
      req,
      metadata: {
        previousStatus: issuer.status,
        newStatus: nextStatus,
        reason: parsed.reason ?? null,
        onChainTxHash,
      },
    });

    return NextResponse.json({
      issuer: {
        id: updated.id,
        issuerCode: updated.issuerCode,
        status: updated.status,
        onChainTxHash: updated.onChainTxHash,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
