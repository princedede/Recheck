import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getStellarConfig } from "@/lib/stellar";

export async function GET() {
  const stellar = getStellarConfig();
  let dbConnected = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbConnected = true;
  } catch {
    dbConnected = false;
  }

  return NextResponse.json({
    ok: true,
    service: "recheck-platform",
    database: dbConnected ? "connected" : "disconnected",
    stellar: {
      network: stellar.network,
      contractId: stellar.contractId || null,
      anchoringEnabled: stellar.isWriteConfigured,
    },
    timestamp: new Date().toISOString(),
  });
}
