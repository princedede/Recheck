import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { UserRole } from "@prisma/client";
import { prisma } from "./prisma";

export const SESSION_COOKIE_NAME = "recheck_session";

function getSessionSecret(): Uint8Array {
  const secret =
    process.env.RECHECK_SESSION_SECRET ||
    "dev-only-recheck-session-secret-change-in-production";
  return new TextEncoder().encode(secret);
}

export class HttpError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function createSessionToken(userId: string): Promise<string> {
  return new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSessionSecret());
}

export async function setSessionCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSessionSecret());
    if (!payload.sub || typeof payload.sub !== "string") return null;

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        issuers: {
          orderBy: { createdAt: "desc" },
        },
        memberships: {
          where: { active: true },
          include: { organization: true },
        },
      },
    });

    if (!user || user.status !== "ACTIVE") return null;
    return user;
  } catch {
    return null;
  }
}

export async function requireUser(allowedRoles?: UserRole[]) {
  const user = await getSessionUser();
  if (!user) {
    throw new HttpError(401, "UNAUTHORIZED", "Authentication is required.");
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    throw new HttpError(
      403,
      "FORBIDDEN",
      "Your account role is not authorized to perform this action."
    );
  }
  return user;
}

export function sanitizeUserForClient(
  user: NonNullable<Awaited<ReturnType<typeof getSessionUser>>>
) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt.toISOString(),
    issuers: user.issuers.map((iss) => ({
      id: iss.id,
      issuerCode: iss.issuerCode,
      issuerType: iss.issuerType,
      displayName: iss.displayName,
      publicKeyHex: iss.publicKeyHex,
      keyVersion: iss.keyVersion,
      status: iss.status,
      approvedAt: iss.approvedAt?.toISOString() ?? null,
      revokedAt: iss.revokedAt?.toISOString() ?? null,
    })),
    organizations: user.memberships.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      type: m.organization.type,
      city: m.organization.city,
      state: m.organization.state,
      status: m.organization.status,
      memberRole: m.role,
    })),
  };
}
