import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  canonicalDigestHex,
  signEvidenceUrlToken,
  verifyDigestSignature,
  ZERO_DIGEST_HEX,
} from "@/lib/crypto";
import {
  PROVENANCE_LABELS,
  RECORD_STATE_META,
} from "@/lib/checklist";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { handleApiError } from "@/lib/api-response";
import { verifyCommitmentOnChain } from "@/lib/stellar";

export async function GET(
  req: Request,
  context: { params: Promise<{ recheckId: string }> }
) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit(`passport:${ip}`, 60, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
      );
    }

    const { recheckId } = await context.params;
    const normalizedId = recheckId.trim().toUpperCase();

    const device = await prisma.device.findUnique({
      where: { recheckId: normalizedId },
      include: {
        organization: { select: { name: true, city: true, state: true, status: true } },
        identifiers: { select: { identifierType: true, createdAt: true } },
        events: {
          orderBy: { sequenceNumber: "asc" },
          include: {
            issuer: {
              select: {
                issuerCode: true,
                displayName: true,
                issuerType: true,
                publicKeyHex: true,
                status: true,
                revokedAt: true,
                revocationReason: true,
              },
            },
            chainAnchor: true,
          },
        },
        inspections: {
          orderBy: { inspectedAt: "desc" },
          include: {
            issuer: {
              select: {
                issuerCode: true,
                displayName: true,
                issuerType: true,
                publicKeyHex: true,
                status: true,
                revokedAt: true,
              },
            },
            items: true,
            evidence: {
              select: {
                id: true,
                fileName: true,
                mimeType: true,
                sizeBytes: true,
                sha256Digest: true,
                caption: true,
                createdAt: true,
              },
            },
          },
        },
        repairs: {
          orderBy: { repairedAt: "desc" },
          include: {
            issuer: {
              select: { issuerCode: true, displayName: true, status: true },
            },
          },
        },
        transfers: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            transferType: true,
            status: true,
            sellerAttestation: true,
            buyerAttestation: true,
            completedAt: true,
            createdAt: true,
          },
        },
        disputes: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            reasonCategory: true,
            description: true,
            status: true,
            resolutionNotes: true,
            resolvedAt: true,
            createdAt: true,
          },
        },
      },
    });

    if (!device) {
      return NextResponse.json(
        {
          error:
            "No ReCheck passport found for this ID. Verify the code on the device label.",
        },
        { status: 404 }
      );
    }

    // Independently recompute canonical digests, chain linkage, and Ed25519 signatures
    let expectedPrevDigest = ZERO_DIGEST_HEX;
    let allDigestsValid = true;
    let allChainLinksValid = true;
    let allSignaturesValid = true;
    let anyRevokedIssuer = false;

    const verifiedEvents = device.events.map((ev) => {
      const recomputedDigest = canonicalDigestHex(ev.canonicalPayload);
      const digestMatches = recomputedDigest === ev.payloadDigest;
      const chainLinkValid = ev.prevEventDigest === expectedPrevDigest;
      expectedPrevDigest = ev.payloadDigest;

      if (!digestMatches) allDigestsValid = false;
      if (!chainLinkValid) allChainLinksValid = false;

      let signatureValid: boolean | null = null;
      if (ev.signatureHex && ev.issuer) {
        signatureValid = verifyDigestSignature(
          ev.payloadDigest,
          ev.signatureHex,
          ev.issuer.publicKeyHex
        );
        if (!signatureValid) allSignaturesValid = false;
        if (ev.issuer.status === "REVOKED") anyRevokedIssuer = true;
      }

      return {
        id: ev.id,
        sequenceNumber: ev.sequenceNumber,
        eventType: ev.eventType,
        provenanceLabel: ev.provenanceLabel,
        provenanceMeta: PROVENANCE_LABELS[ev.provenanceLabel] ?? null,
        payloadDigest: ev.payloadDigest,
        prevEventDigest: ev.prevEventDigest,
        digestMatches,
        chainLinkValid,
        signatureHex: ev.signatureHex,
        signatureValid,
        issuer: ev.issuer
          ? {
              issuerCode: ev.issuer.issuerCode,
              displayName: ev.issuer.displayName,
              issuerType: ev.issuer.issuerType,
              status: ev.issuer.status,
              revokedAt: ev.issuer.revokedAt?.toISOString() ?? null,
            }
          : null,
        chainAnchor: ev.chainAnchor
          ? {
              network: ev.chainAnchor.network,
              contractId: ev.chainAnchor.contractId,
              txHash: ev.chainAnchor.txHash,
              ledgerSequence: ev.chainAnchor.ledgerSequence,
              status: ev.chainAnchor.status,
              anchoredAt: ev.chainAnchor.anchoredAt?.toISOString() ?? null,
            }
          : null,
        createdAt: ev.createdAt.toISOString(),
      };
    });

    // Optional live Soroban RPC verification of the latest confirmed event
    const url = new URL(req.url);
    let liveChainCheck = null;
    if (url.searchParams.get("verifyChain") === "1") {
      const latestConfirmed = [...verifiedEvents]
        .reverse()
        .find((e) => e.chainAnchor?.status === "CONFIRMED");
      if (latestConfirmed) {
        liveChainCheck = await verifyCommitmentOnChain(
          device.recheckId,
          latestConfirmed.payloadDigest
        );
      }
    }

    // Generate short-lived (15 min) signed URLs for approved inspection evidence previews
    const exp = Math.floor(Date.now() / 1000) + 15 * 60;

    return NextResponse.json({
      passport: {
        recheckId: device.recheckId,
        make: device.make,
        model: device.model,
        variant: device.variant,
        storageGb: device.storageGb,
        color: device.color,
        releaseYear: device.releaseYear,
        declaredCondition: device.declaredCondition,
        declaredNotes: device.declaredNotes,
        provenanceLabel: device.provenanceLabel,
        provenanceMeta: PROVENANCE_LABELS[device.provenanceLabel] ?? null,
        recordState: device.recordState,
        recordStateMeta: RECORD_STATE_META[device.recordState] ?? null,
        retailerOrganization: device.organization
          ? {
              name: device.organization.name,
              city: device.organization.city,
              state: device.organization.state,
            }
          : null,
        privateIdentifiersRecorded: device.identifiers.map((i) => i.identifierType),
        createdAt: device.createdAt.toISOString(),
        updatedAt: device.updatedAt.toISOString(),
      },
      integrity: {
        allDigestsValid,
        allChainLinksValid,
        allSignaturesValid,
        anyRevokedIssuer,
        totalEvents: verifiedEvents.length,
        anchoredEvents: verifiedEvents.filter(
          (e) => e.chainAnchor?.status === "CONFIRMED"
        ).length,
        liveChainCheck,
      },
      inspections: device.inspections.map((insp) => ({
        id: insp.id,
        checklistVersion: insp.checklistVersion,
        overallOutcome: insp.overallOutcome,
        summaryNotes: insp.summaryNotes,
        limitations: insp.limitations,
        reportDigest: insp.reportDigest,
        signatureHex: insp.signatureHex,
        signatureVerified: verifyDigestSignature(
          insp.reportDigest,
          insp.signatureHex,
          insp.issuerPublicKeyHex
        ),
        inspectedAt: insp.inspectedAt.toISOString(),
        revokedAt: insp.revokedAt?.toISOString() ?? null,
        revocationReason: insp.revocationReason,
        issuer: {
          issuerCode: insp.issuer.issuerCode,
          displayName: insp.issuer.displayName,
          issuerType: insp.issuer.issuerType,
          status: insp.issuer.status,
          publicKeyPrefix: insp.issuer.publicKeyHex.slice(0, 16) + "…",
        },
        items: insp.items.map((item) => ({
          id: item.id,
          categoryKey: item.categoryKey,
          label: item.label,
          description: item.description,
          result: item.result,
          notes: item.notes,
        })),
        evidence: insp.evidence.map((ev) => ({
          id: ev.id,
          fileName: ev.fileName,
          mimeType: ev.mimeType,
          sizeBytes: ev.sizeBytes,
          sha256Digest: ev.sha256Digest,
          caption: ev.caption,
          signedUrl: `/api/v1/evidence/${ev.id}?exp=${exp}&sig=${signEvidenceUrlToken(ev.id, exp)}`,
        })),
      })),
      repairs: device.repairs.map((r) => ({
        id: r.id,
        serviceProviderName: r.serviceProviderName,
        workSummary: r.workSummary,
        partsReplaced: r.partsReplaced,
        warrantyDays: r.warrantyDays,
        repairedAt: r.repairedAt.toISOString(),
        issuer: r.issuer
          ? {
              issuerCode: r.issuer.issuerCode,
              displayName: r.issuer.displayName,
              status: r.issuer.status,
            }
          : null,
      })),
      transfers: device.transfers.map((t) => ({
        id: t.id,
        transferType: t.transferType,
        status: t.status,
        sellerAttestation: t.sellerAttestation,
        buyerAttestation: t.buyerAttestation,
        completedAt: t.completedAt?.toISOString() ?? null,
        createdAt: t.createdAt.toISOString(),
      })),
      disputes: device.disputes.map((d) => ({
        id: d.id,
        reasonCategory: d.reasonCategory,
        description: d.description,
        status: d.status,
        resolutionNotes: d.resolutionNotes,
        resolvedAt: d.resolvedAt?.toISOString() ?? null,
        createdAt: d.createdAt.toISOString(),
      })),
      timeline: verifiedEvents,
      disclosures: {
        privacyNote:
          "Raw IMEI, serial numbers, personal contact information and full private files are never published to the public blockchain.",
        trustBoundary:
          "A technician signature identifies the key that signed a report; a Stellar/Soroban commitment supports tamper detection. Neither proves physical honesty, device authenticity, absence of theft reports, or legal ownership title.",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
