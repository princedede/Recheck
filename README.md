# ReCheck

**Every device has a story. Make yours verifiable.**  
*Verify before you buy.*

## Real World Utility / Verifiable Data Infrastructure

### Consumer Protection & Device Provenance Infrastructure

ReCheck is a Stellar-based device verification and provenance platform that gives used smartphones a verifiable digital history. Through independent inspections, cryptographic record commitments and Soroban smart contracts, ReCheck helps buyers verify a device's inspection history, repairs and ownership/control records before making a purchase.

**Built on Stellar and Soroban.** The platform brings seller declarations, Ed25519-signed independent technician inspections, repair records, attested control transfers, disputes, and cryptographic commitments into one privacy-preserving **Device Passport**.

The initial market focus is used smartphones in Nigeria.

## What is implemented

This repository contains the full-stack Next.js 15 + PostgreSQL (Prisma) + Stellar/Soroban platform across Phases 0–5 of the roadmap:

- **Phase 0 — Landing, consent-based waitlist, privacy & contact:**
  - Live landing page (`/`) with opaque ReCheck ID lookup bar and consent-based pilot waitlist (`POST /api/v1/waitlist`)
  - Privacy policy, data classification & trust-boundary documentation (`/privacy`) and pilot contact hub (`/contact`)
- **Phase 1 — Foundation, Auth, RBAC, Evidence Storage & CI:**
  - Full PostgreSQL relational schema (`prisma/schema.prisma`) covering Users, Organizations, Memberships, Issuers, Devices, DeviceIdentifiers, DeviceEvents, Inspections, InspectionItems, EvidenceObjects, RepairRecords, TransferRecords, Disputes, ChainAnchors, and AuditLogs
  - Secure email/password auth (`scrypt` + HTTP-only JWT sessions via `jose`) with server-enforced RBAC (`BUYER`, `SELLER`, `RETAILER`, `TECHNICIAN`, `ADMIN`)
  - Private evidence uploads (`POST /api/v1/evidence`) stored outside `public/` with MIME/size validation, SHA-256 content hashes, and short-lived HMAC-signed URLs (`GET /api/v1/evidence/[id]`)
  - Immutable `AuditLog` tracking and GitHub Actions CI (`.github/workflows/ci.yml`)
- **Phase 2 — Device Registration & Public QR Passport:**
  - High-entropy opaque ReCheck IDs (`RC-XXXX-XXXX-XXXX`, Crockford Base32)
  - AES-256-GCM encrypted IMEI/serial storage at rest + keyed HMAC-SHA256 duplicate detection (never raw hashes)
  - Dynamic SVG QR code generation (`GET /api/v1/devices/[recheckId]/qr`)
  - Privacy-filtered public passport lookup (`/passport` and `/passport/[recheckId]`) with rate limiting and live digest/chain/signature recomputation
- **Phase 3 — Independent Inspections & Issuer Signatures:**
  - Approved Technician & Retailer issuer registry with Ed25519 keypairs, key rotation, suspension, and revocation
  - Structured versioned checklist (`v1.0`, 7 hardware/identity categories) with explicit outcomes (`PASS`, `ISSUE_FOUND`, `NOT_TESTED`, `NOT_APPLICABLE`), notes, limitations, and evidence links
  - Deterministic canonical JSON serialization (`lib/crypto.ts`) + SHA-256 report digest + Ed25519 signature verification
- **Phase 4 — Lifecycle & Governance Workflows:**
  - Append-only hash-chained `DeviceEvent` timeline
  - Repair & service history logging (`POST /api/v1/devices/[recheckId]/repairs`)
  - Two-party control transfer initiation & acceptance (`POST/PATCH /api/v1/devices/[recheckId]/transfers`) with explicit non-legal-title disclaimers
  - Buyer/stakeholder dispute submission & Admin resolution/revocation (`POST/PATCH /api/v1/devices/[recheckId]/disputes`)
  - Role-aware Partner/Technician/Admin workspace (`/dashboard`)
- **Phase 5 — Stellar & Soroban Verification Layer:**
  - Privacy-preserving Rust Soroban smart contract (`contracts/recheck-registry`) storing only opaque device hashes, chained 32-byte event digests, and issuer authorization state (zero PII or raw IMEI)
  - Transactional `ChainAnchor` outbox (`lib/events.ts`, `lib/stellar.ts`, `POST /api/v1/outbox/process`) and live read-only Soroban RPC commitment verification on public passports (`?verifyChain=1`)
  - **Deployed on Stellar Testnet:** `CCIWE7JKBUHPP73EGS2N4WFBVMPUZEJZNJMYYEHK4XPQVO6NQZ7WZFKD` ([Stellar Lab](https://lab.stellar.org/r/testnet/contract/CCIWE7JKBUHPP73EGS2N4WFBVMPUZEJZNJMYYEHK4XPQVO6NQZ7WZFKD))

## Product principles & verification language

- **Explicit labels, never an opaque trust score:** records distinguish `Seller declared`, `Independent inspection`, and `Retailer certified`, with explicit states (`verified`, `declared`, `partially_verified`, `unverified`, `disputed`, `revoked`).
- **Privacy by default:** raw IMEIs, serial numbers, personal data, and private files are never written to a public blockchain.
- **No false guarantees:** a signature identifies the signing key; a hash commitment detects tampering. Neither proves physical honesty, authenticity, clean legal title, or absence from external theft databases.

## Run locally

Requirements: Node.js 20+, PostgreSQL database URL, and (optionally) Rust + Stellar CLI for smart contract development.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# Set DATABASE_URL in .env to your PostgreSQL connection string
# (Optionally set STELLAR_RELAYER_SECRET to submit live Testnet anchors)

# 3. Push schema & seed demo accounts + sample passports
npx prisma db push
npm run db:seed

# 4. Run development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Seeded pilot demo accounts (password: `RecheckPilot2026!`)

| Role | Email | Capabilities |
|---|---|---|
| Admin | `admin@recheck.ng` | Approve/revoke/rotate issuers, resolve disputes, process Stellar outbox, view audit logs & waitlist |
| Technician | `tech@recheck.ng` | Approved issuer (`ISS-TECH-NG01`), submit Ed25519-signed inspections, upload evidence |
| Retailer | `retailer@recheck.ng` | Approved issuer (`ISS-RET-NG01`), register certified inventory, log repairs, initiate transfers |
| Seller | `seller@recheck.ng` | Register devices, generate QR labels, initiate transfers |
| Buyer | `buyer@recheck.ng` | Accept incoming passport transfers, inspect passports, raise disputes |

Sample seeded passport IDs: `RC-8F2K-19QX`, `RC-4M9V-72KP`, `RC-9T3D-55WN`.

### Tests & smart contract build

```bash
npm run typecheck
npm test
npm run build

# Soroban smart contract tests & WASM build
cd contracts/recheck-registry
cargo test
stellar contract build
```

## Architecture and roadmap

- [System architecture](docs/ARCHITECTURE.md)
- [Product and engineering roadmap](docs/ROADMAP.md)
