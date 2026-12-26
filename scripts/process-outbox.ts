import { prisma } from "../lib/prisma";
import { processPendingAnchors, verifyCommitmentOnChain } from "../lib/stellar";

async function main() {
  console.log("Processing pending Stellar/Soroban outbox anchors...");
  const result = await processPendingAnchors(20);
  console.log("Outbox result:", JSON.stringify(result, null, 2));

  const confirmed = await prisma.chainAnchor.findMany({
    where: { status: "CONFIRMED" },
    include: {
      device: { select: { recheckId: true } },
      deviceEvent: { select: { sequenceNumber: true, eventType: true } },
    },
    orderBy: [{ deviceId: "asc" }, { deviceEvent: { sequenceNumber: "asc" } }],
  });

  console.log(`\nConfirmed anchors (${confirmed.length}):`);
  for (const a of confirmed) {
    console.log(
      ` - ${a.device.recheckId} #${a.deviceEvent.sequenceNumber} (${a.deviceEvent.eventType}) -> tx=${a.txHash} ledger=${a.ledgerSequence}`
    );
  }

  const latestSample = confirmed.find(
    (c) => c.device.recheckId === "RC-8F2K-19QX"
  );
  if (latestSample) {
    const verification = await verifyCommitmentOnChain(
      latestSample.device.recheckId,
      latestSample.eventDigest
    );
    console.log(
      "\nLive Soroban RPC verify_commitment(RC-8F2K-19QX):",
      JSON.stringify(verification, null, 2)
    );
  }
}

main()
  .catch((err) => {
    console.error("Outbox run failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
