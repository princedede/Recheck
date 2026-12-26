import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  canonicalDigestHex,
  canonicalize,
  decryptSecret,
  encryptSecret,
  generateEd25519Keypair,
  generateRecheckId,
  hashPassword,
  hmacFingerprint,
  maskIdentifierLastFour,
  signDigestHex,
  signEvidenceUrlToken,
  verifyDigestSignature,
  verifyEvidenceUrlToken,
  verifyPassword,
} from "../lib/crypto";

describe("ReCheck cryptographic primitives", () => {
  it("produces deterministic canonical JSON and identical SHA-256 digests regardless of key order", () => {
    const a = { z: 1, a: { d: true, b: "hello" }, list: [3, 1, 2] };
    const b = { list: [3, 1, 2], a: { b: "hello", d: true }, z: 1 };
    assert.equal(canonicalize(a), canonicalize(b));
    assert.equal(canonicalDigestHex(a), canonicalDigestHex(b));
    assert.equal(canonicalDigestHex(a).length, 64);
  });

  it("encrypts and decrypts sensitive IMEI values with AES-256-GCM", () => {
    const imei = "356789112233445";
    const enc1 = encryptSecret(imei);
    const enc2 = encryptSecret(imei);
    assert.notEqual(enc1, enc2);
    assert.equal(enc1.includes(imei), false);
    assert.equal(decryptSecret(enc1), imei);
    assert.equal(decryptSecret(enc2), imei);
  });

  it("computes consistent keyed HMAC fingerprints across formatting variations", () => {
    const h1 = hmacFingerprint("356789-1122-33445", "IMEI");
    const h2 = hmacFingerprint("356789 1122 33445", "IMEI");
    const h3 = hmacFingerprint("356789112233445", "SERIAL");
    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
    assert.equal(maskIdentifierLastFour("356789-1122-33445"), "••••3445");
  });

  it("generates high-entropy opaque ReCheck IDs using Crockford Base32", () => {
    const id1 = generateRecheckId();
    const id2 = generateRecheckId();
    assert.match(
      id1,
      /^RC-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/
    );
    assert.notEqual(id1, id2);
  });

  it("signs and verifies canonical report digests using Ed25519 issuer keys", () => {
    const { publicKeyHex, privateKeyPem } = generateEd25519Keypair();
    assert.equal(publicKeyHex.length, 64);

    const digest = canonicalDigestHex({
      device: "RC-8F2K-19QX",
      outcome: "VERIFIED",
    });
    const sig = signDigestHex(digest, privateKeyPem);
    assert.equal(verifyDigestSignature(digest, sig, publicKeyHex), true);

    const tampered = canonicalDigestHex({
      device: "RC-8F2K-19QX",
      outcome: "TAMPERED",
    });
    assert.equal(verifyDigestSignature(tampered, sig, publicKeyHex), false);
  });

  it("hashes and verifies passwords with scrypt", () => {
    const hash = hashPassword("StrongPass123!");
    assert.equal(verifyPassword("StrongPass123!", hash), true);
    assert.equal(verifyPassword("WrongPass!", hash), false);
  });

  it("validates short-lived signed evidence URLs and rejects expired tokens", () => {
    const futureExp = Math.floor(Date.now() / 1000) + 600;
    const pastExp = Math.floor(Date.now() / 1000) - 10;
    const validSig = signEvidenceUrlToken("ev_123", futureExp);
    const expiredSig = signEvidenceUrlToken("ev_123", pastExp);

    assert.equal(verifyEvidenceUrlToken("ev_123", futureExp, validSig), true);
    assert.equal(verifyEvidenceUrlToken("ev_999", futureExp, validSig), false);
    assert.equal(verifyEvidenceUrlToken("ev_123", pastExp, expiredSig), false);
  });
});
