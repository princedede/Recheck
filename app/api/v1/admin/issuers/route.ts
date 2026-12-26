import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { adminCreateIssuerSchema } from "@/lib/validation";
import { encryptSecret, generateEd25519Keypair } from "@/lib/crypto";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { getStellarConfig, registerIssuerOnChain } from "@/lib/stellar";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const issuers = await prisma.issuer.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, fullName: true, email: true, role: true } },
        organization: { select: { id: true, name: true, city: true, state: true } },
        _count: { select: { inspections: true, repairs: true } },
      },
    });

    return NextResponse.json({
      issuers: issuers.map((i) => ({
        id: i.id,
        issuerCode: i.issuerCode,
        issuerType: i.issuerType,
        displayName: i.displayName,
        publicKeyHex: i.publicKeyHex,
        keyVersion: i.keyVersion,
        status: i.status,
        approvedAt: i.approvedAt?.toISOString() ?? null,
        revokedAt: i.revokedAt?.toISOString() ?? null,
        revocationReason: i.revocationReason,
        onChainTxHash: i.onChainTxHash,
        createdAt: i.createdAt.toISOString(),
        user: i.user,
        organization: i.organization,
        counts: i._count,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireUser(["ADMIN"]);
    const body = await req.json();
    const parsed = adminCreateIssuerSchema.parse(body);

    const targetUser = await prisma.user.findUnique({
      where: { email: parsed.userEmail.toLowerCase() },
    });
    if (!targetUser) {
      throw new HttpError(
        404,
        "USER_NOT_FOUND",
        `No user account found for ${parsed.userEmail}.`
      );
    }

    const { publicKeyHex, privateKeyPem } = generateEd25519Keypair();
    const prefix = parsed.issuerType === "TECHNICIAN" ? "ISS-TECH" : "ISS-RET";
    const issuerCode = `${prefix}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

    let onChainTxHash: string | null = null;
    if (parsed.autoApprove && getStellarConfig().isWriteConfigured) {
      try {
        const res = await registerIssuerOnChain({
          issuerCode,
          publicKeyHex,
          issuerType: parsed.issuerType,
        });
        onChainTxHash = res.txHash;
      } catch (err) {
        console.warn("[Admin] Soroban issuer registration skipped/failed:", err);
      }
    }

    const issuer = await prisma.issuer.create({
      data: {
        issuerCode,
        userId: targetUser.id,
        organizationId: parsed.organizationId || null,
        issuerType: parsed.issuerType,
        displayName: parsed.displayName,
        publicKeyHex,
        encryptedPrivateKey: encryptSecret(privateKeyPem),
        status: parsed.autoApprove ? "ACTIVE" : "PENDING",
        approvedById: parsed.autoApprove ? admin.id : null,
        approvedAt: parsed.autoApprove ? new Date() : null,
        onChainTxHash,
      },
    });

    await writeAuditLog({
      actorUserId: admin.id,
      action: "ADMIN_ISSUER_CREATED",
      targetType: "Issuer",
      targetId: issuer.issuerCode,
      req,
      metadata: {
        issuerType: issuer.issuerType,
        status: issuer.status,
        onChainTxHash,
      },
    });

    return NextResponse.json(
      {
        issuer: {
          id: issuer.id,
          issuerCode: issuer.issuerCode,
          displayName: issuer.displayName,
          issuerType: issuer.issuerType,
          publicKeyHex: issuer.publicKeyHex,
          status: issuer.status,
          onChainTxHash: issuer.onChainTxHash,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
