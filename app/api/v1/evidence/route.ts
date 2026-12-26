import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireUser, HttpError } from "@/lib/auth";
import { saveEvidenceFile } from "@/lib/storage";
import { writeAuditLog } from "@/lib/audit";
import { handleApiError } from "@/lib/api-response";

export async function POST(req: Request) {
  try {
    const user = await requireUser(["TECHNICIAN", "RETAILER", "SELLER", "ADMIN"]);
    const formData = await req.formData();

    const file = formData.get("file");
    const recheckId = String(formData.get("recheckId") || "").trim().toUpperCase();
    const caption = String(formData.get("caption") || "").trim().slice(0, 240);

    if (!(file instanceof File)) {
      throw new HttpError(400, "MISSING_FILE", "Attach an image or PDF file.");
    }
    if (!recheckId) {
      throw new HttpError(400, "MISSING_DEVICE", "recheckId is required.");
    }

    const device = await prisma.device.findUnique({ where: { recheckId } });
    if (!device) {
      throw new HttpError(404, "NOT_FOUND", "Device passport not found.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const saved = await saveEvidenceFile({
      buffer,
      fileName: file.name || "evidence",
      mimeType: file.type || "application/octet-stream",
    });

    const record = await prisma.evidenceObject.create({
      data: {
        deviceId: device.id,
        uploaderId: user.id,
        fileName: saved.safeFileName,
        mimeType: file.type,
        sizeBytes: saved.sizeBytes,
        sha256Digest: saved.sha256Digest,
        storageKey: saved.storageKey,
        caption: caption || null,
        retentionUntil: new Date(Date.now() + 1000 * 60 * 60 * 24 * 365 * 3), // 3-year retention
      },
    });

    await writeAuditLog({
      actorUserId: user.id,
      action: "EVIDENCE_UPLOADED",
      targetType: "Device",
      targetId: device.recheckId,
      req,
      metadata: {
        evidenceId: record.id,
        mimeType: record.mimeType,
        sizeBytes: record.sizeBytes,
        sha256Digest: record.sha256Digest,
      },
    });

    return NextResponse.json(
      {
        evidence: {
          id: record.id,
          fileName: record.fileName,
          mimeType: record.mimeType,
          sizeBytes: record.sizeBytes,
          sha256Digest: record.sha256Digest,
          caption: record.caption,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
