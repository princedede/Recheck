import crypto from "crypto";

const CROCKFORD_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");

function getHmacSecret(): string {
  return (
    process.env.RECHECK_HMAC_SECRET ||
    "dev-only-recheck-hmac-secret-do-not-use-in-production"
  );
}

function getEncryptionKey(): Buffer {
  const raw =
    process.env.RECHECK_ENCRYPTION_KEY ||
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    return Buffer.from(raw, "hex");
  }
  return crypto.createHash("sha256").update(raw).digest();
}

/**
 * Deterministic RFC-8785-compatible JSON canonicalization (recursive lexicographical key sort).
 * Ensures identical records always produce identical SHA-256 digests across runtimes.
 */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (value instanceof Date) {
    return JSON.stringify(value.toISOString());
  }
  if (Array.isArray(value)) {
    return "[" + value.map((item) => canonicalize(item)).join(",") + "]";
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return (
    "{" +
    keys
      .map((k) => JSON.stringify(k) + ":" + canonicalize(obj[k]))
      .join(",") +
    "}"
  );
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function canonicalDigestHex(payload: unknown): string {
  return sha256Hex(canonicalize(payload));
}

/**
 * Normalize an IMEI or serial number and compute a keyed HMAC-SHA256 fingerprint.
 * Uses a server-held secret (never a plain hash) to prevent offline IMEI enumeration.
 */
export function normalizeIdentifier(raw: string): string {
  return raw.replace(/[\s-]+/g, "").trim().toUpperCase();
}

export function hmacFingerprint(rawIdentifier: string, type: string): string {
  const normalized = normalizeIdentifier(rawIdentifier);
  return crypto
    .createHmac("sha256", getHmacSecret())
    .update(`${type.toUpperCase()}:${normalized}`)
    .digest("hex");
}

export function maskIdentifierLastFour(rawIdentifier: string): string {
  const normalized = normalizeIdentifier(rawIdentifier);
  const last4 = normalized.slice(-4);
  return `••••${last4}`;
}

/**
 * Authenticated AES-256-GCM encryption for sensitive device identifiers and issuer keys.
 */
export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decryptSecret(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported encrypted secret format");
  }
  const [, ivHex, tagHex, cipherHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(cipherHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

/**
 * Generates a high-entropy opaque ReCheck ID (e.g. RC-8F2K-19QX-4M7P)
 * with 60 bits of randomness using Crockford Base32 (no ambiguous I/L/O/U).
 */
export function generateRecheckId(): string {
  const bytes = crypto.randomBytes(12);
  let chars = "";
  for (let i = 0; i < 12; i++) {
    chars += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
  }
  return `RC-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

/**
 * Generates an Ed25519 issuer signing keypair.
 * Returns raw 32-byte publicKeyHex (compatible with Soroban BytesN<32>) and PKCS8 PEM private key.
 */
export function generateEd25519Keypair(): {
  publicKeyHex: string;
  privateKeyPem: string;
} {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  const spkiDer = publicKey.export({ format: "der", type: "spki" }) as Buffer;
  const rawPub = spkiDer.subarray(spkiDer.length - 32);
  const privateKeyPem = privateKey.export({
    format: "pem",
    type: "pkcs8",
  }) as string;
  return {
    publicKeyHex: rawPub.toString("hex"),
    privateKeyPem,
  };
}

export function signDigestHex(digestHex: string, privateKeyPem: string): string {
  const privateKey = crypto.createPrivateKey(privateKeyPem);
  const signature = crypto.sign(
    null,
    Buffer.from(digestHex, "hex"),
    privateKey
  );
  return signature.toString("hex");
}

export function verifyDigestSignature(
  digestHex: string,
  signatureHex: string,
  publicKeyHex: string
): boolean {
  try {
    const rawPub = Buffer.from(publicKeyHex, "hex");
    if (rawPub.length !== 32) return false;
    const spkiDer = Buffer.concat([ED25519_SPKI_PREFIX, rawPub]);
    const publicKey = crypto.createPublicKey({
      key: spkiDer,
      format: "der",
      type: "spki",
    });
    return crypto.verify(
      null,
      Buffer.from(digestHex, "hex"),
      publicKey,
      Buffer.from(signatureHex, "hex")
    );
  } catch {
    return false;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const [, salt, expectedHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signEvidenceUrlToken(
  evidenceId: string,
  expiresAtUnix: number
): string {
  return crypto
    .createHmac("sha256", getHmacSecret())
    .update(`evidence:${evidenceId}:${expiresAtUnix}`)
    .digest("hex");
}

export function verifyEvidenceUrlToken(
  evidenceId: string,
  expiresAtUnix: number,
  signature: string
): boolean {
  if (Date.now() / 1000 > expiresAtUnix) return false;
  const expected = signEvidenceUrlToken(evidenceId, expiresAtUnix);
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signature, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export const ZERO_DIGEST_HEX = "0".repeat(64);
