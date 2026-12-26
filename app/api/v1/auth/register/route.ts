import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { registerUserSchema } from "@/lib/validation";
import {
  encryptSecret,
  generateEd25519Keypair,
  hashPassword,
} from "@/lib/crypto";
import {
  createSessionToken,
  getSessionUser,
  sanitizeUserForClient,
  setSessionCookie,
} from "@/lib/auth";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many registration attempts. Please try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = registerUserSchema.parse(body);
    const email = parsed.email.toLowerCase();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(parsed.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: parsed.fullName,
          phone: parsed.phone || null,
          role: parsed.role,
        },
      });

      let organizationId: string | null = null;
      if (parsed.role === "RETAILER" && parsed.organizationName) {
        const org = await tx.organization.create({
          data: {
            name: parsed.organizationName,
            type: "RETAILER",
            city: parsed.city || "Lagos",
            state: parsed.state || "Lagos",
            status: "PENDING",
          },
        });
        organizationId = org.id;
        await tx.membership.create({
          data: {
            userId: user.id,
            organizationId: org.id,
            role: "OWNER",
          },
        });
      }

      // Technicians and Retailers automatically receive a PENDING issuer application
      if (parsed.role === "TECHNICIAN" || parsed.role === "RETAILER") {
        const { publicKeyHex, privateKeyPem } = generateEd25519Keypair();
        const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
        const prefix = parsed.role === "TECHNICIAN" ? "ISS-TECH" : "ISS-RET";
        await tx.issuer.create({
          data: {
            issuerCode: `${prefix}-${suffix}`,
            userId: user.id,
            organizationId,
            issuerType: parsed.role === "TECHNICIAN" ? "TECHNICIAN" : "RETAILER",
            displayName: parsed.organizationName || parsed.fullName,
            publicKeyHex,
            encryptedPrivateKey: encryptSecret(privateKeyPem),
            status: "PENDING",
          },
        });
      }

      return user;
    });

    const token = await createSessionToken(created.id);
    await setSessionCookie(token);

    await writeAuditLog({
      actorUserId: created.id,
      action: "AUTH_REGISTER",
      targetType: "User",
      targetId: created.id,
      req,
      metadata: { role: created.role },
    });

    const freshUser = await getSessionUser();
    return NextResponse.json(
      { user: freshUser ? sanitizeUserForClient(freshUser) : null },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
