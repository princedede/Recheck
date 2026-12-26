import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { waitlistSchema } from "@/lib/validation";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`waitlist:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const body = await req.json();
    const parsed = waitlistSchema.parse(body);
    const normalizedEmail = parsed.email.toLowerCase();

    const entry = await prisma.waitlistEntry.upsert({
      where: { email: normalizedEmail },
      update: {
        role: parsed.role,
        city: parsed.city || null,
        notes: parsed.notes || null,
        consentGiven: true,
        consentAt: new Date(),
      },
      create: {
        email: normalizedEmail,
        role: parsed.role,
        city: parsed.city || null,
        notes: parsed.notes || null,
        consentGiven: true,
        consentAt: new Date(),
      },
    });

    return NextResponse.json(
      {
        ok: true,
        id: entry.id,
        message: "You're registered for the ReCheck Nigeria pilot updates.",
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const entries = await prisma.waitlistEntry.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return NextResponse.json({ entries });
  } catch (err) {
    return handleApiError(err);
  }
}
