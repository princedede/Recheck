import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/lib/validation";
import { verifyPassword } from "@/lib/crypto";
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
    const rl = checkRateLimit(`login:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a minute." },
        { status: 429 }
      );
    }

    const body = await req.json();
    const parsed = loginSchema.parse(body);
    const email = parsed.email.toLowerCase();

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !verifyPassword(parsed.password, user.passwordHash)) {
      await writeAuditLog({
        actorUserId: user?.id ?? null,
        action: "AUTH_LOGIN",
        targetType: "User",
        targetId: user?.id ?? email,
        outcome: "DENIED",
        req,
      });
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "This account has been suspended." },
        { status: 403 }
      );
    }

    const token = await createSessionToken(user.id);
    await setSessionCookie(token);

    await writeAuditLog({
      actorUserId: user.id,
      action: "AUTH_LOGIN",
      targetType: "User",
      targetId: user.id,
      req,
    });

    const freshUser = await getSessionUser();
    return NextResponse.json({
      user: freshUser ? sanitizeUserForClient(freshUser) : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
