# ReCheck Product and Engineering Roadmap

## Phase 0 — Website and product definition

- [x] Recover the deployed Next.js website source into this repository.
- [x] Document the product concept and proposed architecture.
- [x] Replace prototype waitlist interaction with a consent based, production backed signup flow (`POST /api/v1/waitlist`).
- [x] Add product contact (`/contact`) and privacy information (`/privacy`).

## Phase 1 — Foundation

- [x] Confirm user roles, organization model and issuer approval policy.
- [x] Finalize data classification, privacy policy and trust boundary disclosures.
- [x] Implement API service (`app/api/v1/**`), PostgreSQL schema (`prisma/schema.prisma`) and seed data (`prisma/seed.ts`).
- [x] Implement authentication (`scrypt` + HTTP-only JWT sessions), role based authorization and immutable audit logging.
- [x] Implement private evidence storage (`lib/storage.ts`), MIME/size validation and short-lived HMAC-signed URLs.
- [x] Add automated unit tests (`tests/*.test.ts`), type checking and GitHub Actions CI (`.github/workflows/ci.yml`).

## Phase 2 — Device registration and public passport

- [x] Implement device registration and high-entropy opaque ReCheck IDs (`RC-XXXX-XXXX-XXXX`).
- [x] Add AES-256-GCM encrypted identifier handling and keyed HMAC-SHA256 duplicate detection.
- [x] Implement seller declarations and clear provenance labels.
- [x] Generate QR codes (`GET /api/v1/devices/[recheckId]/qr`) that resolve to public passport pages.
- [x] Add privacy filtered passport lookup (`/passport/[recheckId]`) and rate-limited anti-enumeration controls.

## Phase 3 — Independent inspections

- [x] Approve technician and retailer issuers with Ed25519 signing keys.
- [x] Implement versioned inspection checklists (`v1.0`, 7 smartphone categories).
- [x] Capture per-item outcomes (`PASS`, `ISSUE_FOUND`, `NOT_TESTED`, `NOT_APPLICABLE`), notes and evidence.
- [x] Implement canonical report serialization, Ed25519 issuer signatures and key rotation/revocation.
- [x] Display inspection scope, issuer, date, signature verification and limitations on the passport.

## Phase 4 — Lifecycle and trust workflows

- [x] Append repair and service records.
- [x] Implement disputes, review outcomes and record revocations.
- [x] Implement transfer attestations and clear distinction between recorded transfer and legal title.
- [x] Add administrative review tools (`/dashboard` Admin tab) and immutable audit history.

## Phase 5 — Stellar and Soroban verification

- [x] Finalize contract interface (`contracts/recheck-registry/src/lib.rs`) with zero PII on-chain.
- [x] Implement issuer registry and compact hash-chained event commitment contracts with unit tests (`cargo test`).
- [x] Build the transactional `ChainAnchor` outbox, retry and reconciliation worker (`lib/stellar.ts`, `POST /api/v1/outbox/process`).
- [x] Deploy and initialize on Stellar Testnet (`CCIWE7JKBUHPP73EGS2N4WFBVMPUZEJZNJMYYEHK4XPQVO6NQZ7WZFKD`).
- [ ] Add independent third-party contract review and formal security audit.
- [ ] Only then plan a mainnet release.

## Phase 6 — Pilot and scale

- [ ] Pilot with used phone retailers, independent technicians and buyers in Nigeria.
- [ ] Measure registration completion, inspection coverage, passport scans and dispute rates.
- [ ] Audit inspection quality and issuer reliability.
- [ ] Improve operational support, fraud monitoring and partner onboarding.
- [ ] Expand to additional device categories or markets only after the smartphone workflow is reliable.
