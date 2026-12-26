import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import { sha256Hex } from "./crypto";

export const ALLOWED_EVIDENCE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024; // 5 MB

function getStorageRoot(): string {
  const dir = process.env.RECHECK_STORAGE_DIR || ".recheck-storage";
  return path.isAbsolute(dir) ? dir : path.join(process.cwd(), dir);
}

export async function saveEvidenceFile(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<{
  storageKey: string;
  sha256Digest: string;
  sizeBytes: number;
  safeFileName: string;
}> {
  if (!ALLOWED_EVIDENCE_MIMES.has(params.mimeType)) {
    throw new Error(
      `Unsupported file type: ${params.mimeType}. Allowed: JPEG, PNG, WebP, PDF.`
    );
  }
  if (params.buffer.byteLength === 0 || params.buffer.byteLength > MAX_EVIDENCE_BYTES) {
    throw new Error("Evidence file must be between 1 byte and 5 MB.");
  }

  const extMap: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "application/pdf": ".pdf",
  };
  const ext = extMap[params.mimeType] || ".bin";
  const safeFileName = params.fileName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 120);
  const sha256Digest = sha256Hex(params.buffer);
  const uniqueId = crypto.randomBytes(12).toString("hex");
  const storageKey = `${uniqueId}${ext}`;

  const root = getStorageRoot();
  await fs.mkdir(root, { recursive: true });
  const fullPath = path.join(root, storageKey);
  await fs.writeFile(fullPath, params.buffer);

  return {
    storageKey,
    sha256Digest,
    sizeBytes: params.buffer.byteLength,
    safeFileName,
  };
}

export async function readEvidenceFile(storageKey: string): Promise<Buffer> {
  // Prevent directory traversal
  const cleanKey = path.basename(storageKey);
  if (cleanKey !== storageKey) {
    throw new Error("Invalid storage key");
  }
  const fullPath = path.join(getStorageRoot(), cleanKey);
  return fs.readFile(fullPath);
}
