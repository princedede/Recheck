import type {
  DeviceEventType,
  Issuer,
  Prisma,
  ProvenanceLabel,
} from "@prisma/client";
import {
  canonicalDigestHex,
  decryptSecret,
  signDigestHex,
  ZERO_DIGEST_HEX,
} from "./crypto";

export interface AppendEventInput {
  tx: Prisma.TransactionClient;
  deviceId: string;
  recheckId: string;
  eventType: DeviceEventType;
  provenanceLabel: ProvenanceLabel;
  actorUserId?: string | null;
  issuer?: Pick<
    Issuer,
    "id" | "issuerCode" | "encryptedPrivateKey" | "keyVersion" | "status"
  > | null;
  data: Record<string, unknown>;
}

/**
 * Appends an immutable, hash-chained DeviceEvent and writes a matching ChainAnchor
 * outbox record inside the same database transaction.
 */
export async function appendDeviceEvent({
  tx,
  deviceId,
  recheckId,
  eventType,
  provenanceLabel,
  actorUserId,
  issuer,
  data,
}: AppendEventInput) {
  const lastEvent = await tx.deviceEvent.findFirst({
    where: { deviceId },
    orderBy: { sequenceNumber: "desc" },
    select: { id: true, sequenceNumber: true, payloadDigest: true },
  });

  const sequenceNumber = (lastEvent?.sequenceNumber ?? 0) + 1;
  const prevEventDigest = lastEvent?.payloadDigest ?? ZERO_DIGEST_HEX;
  const recordedAt = new Date().toISOString();

  const canonicalPayload: Record<string, unknown> = {
    schemaVersion: "recheck.event.v1",
    recheckId,
    sequenceNumber,
    eventType,
    provenanceLabel,
    prevEventDigest,
    issuerCode: issuer?.issuerCode ?? null,
    recordedAt,
    data,
  };

  const payloadDigest = canonicalDigestHex(canonicalPayload);

  let signatureHex: string | null = null;
  let signatureKeyVersion: number | null = null;

  if (issuer) {
    if (issuer.status !== "ACTIVE") {
      throw new Error("Issuer is not active and cannot sign records.");
    }
    const privateKeyPem = decryptSecret(issuer.encryptedPrivateKey);
    signatureHex = signDigestHex(payloadDigest, privateKeyPem);
    signatureKeyVersion = issuer.keyVersion;
  }

  const event = await tx.deviceEvent.create({
    data: {
      deviceId,
      sequenceNumber,
      eventType,
      provenanceLabel,
      actorUserId: actorUserId ?? null,
      issuerId: issuer?.id ?? null,
      prevEventId: lastEvent?.id ?? null,
      prevEventDigest,
      canonicalPayload: canonicalPayload as Prisma.InputJsonValue,
      payloadDigest,
      signatureHex,
      signatureKeyVersion,
    },
  });

  const network =
    process.env.STELLAR_NETWORK === "mainnet"
      ? "stellar-mainnet"
      : "stellar-testnet";

  const anchor = await tx.chainAnchor.create({
    data: {
      deviceEventId: event.id,
      deviceId,
      eventDigest: payloadDigest,
      prevDigest: prevEventDigest,
      network,
      contractId: process.env.STELLAR_CONTRACT_ID || null,
      status: "PENDING",
    },
  });

  return { event, anchor, canonicalPayload, payloadDigest, signatureHex };
}
