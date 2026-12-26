import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api-response";

export async function GET() {
  try {
    await requireUser(["ADMIN"]);
    const disputes = await prisma.dispute.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        device: {
          select: { recheckId: true, make: true, model: true, recordState: true },
        },
        resolvedBy: { select: { fullName: true, email: true } },
      },
      take: 100,
    });
    return NextResponse.json({ disputes });
  } catch (err) {
    return handleApiError(err);
  }
}
