# ReCheck System Architecture

## 1. Purpose and scope

ReCheck is intended to provide a verifiable, privacy conscious history for used smartphones. It connects buyers, sellers and retailers, approved independent technicians, and platform administrators through a device passport.

This document describes the proposed target architecture. The checked in application is currently a Next.js website prototype; the API, database, storage, identity workflows and Soroban contracts below remain planned until implemented and independently tested.

## 2. Actors and responsibilities

| Actor | Responsibilities | Trust boundary |
|---|---|---|
| Buyer | Scan a QR code, inspect available declarations and reports, raise a concern | Public, read only passport access; no privileged record creation |
| Seller | Register a device and submit device details and declarations | Seller supplied claims remain labelled as declarations |
| Retailer | Register inventory and issue records under an authorized organization | Organization identity and authorization must be verified |
| Technician | Inspect a device, record checklist outcomes and evidence, sign a report | Approval, key control, training and audit history are required |
| Administrator | Review issuer applications, manage roles, handle disputes and revoke compromised issuers | Privileged actions must be authenticated, authorized and audited |

## 3. High level architecture

```mermaid
flowchart TB
  subgraph Clients[Client applications]
    Web[Next.js web app]
    Mobile[Mobile client, future]
    Scan[Public QR and passport view]
  end
  subgraph Platform[Application platform]
    API[API gateway / application API]
    Auth[Authentication and role authorization]
    Device[Device registry service]
    Inspection[Inspection and issuer service]
    History[History, transfer and dispute service]
    Worker[Outbox and chain transaction worker]
  end
  subgraph Data[Private data layer]
    DB[(PostgreSQL)]
    Object[(Private S3 compatible evidence storage)]
    Audit[(Append only application audit log)]
  end
  subgraph Chain[Public verification layer]
    Soroban[ Soroban contracts ]
    Stellar[Stellar network]
  end
  Web --> API
  Mobile --> API
  Scan --> API
  API --> Auth
  API --> Device
  API --> Inspection
  API --> History
  Device --> DB
  Inspection --> DB
  History --> DB
  Inspection --> Object
  API --> Audit
  DB --> Worker
  Worker --> Soroban
  Soroban --> Stellar
```

### Main components

- **Web client:** Next.js interface for onboarding, device registration, inspections, public passports and administration. The current repository contains only a public marketing prototype.
- **API:** Fastify or NestJS service exposing authenticated workflows and public passport reads. Enforce authorization and validation server side; never trust client supplied role claims.
- **Identity and access:** user authentication plus role and organization membership. Technician and retailer issuer status is separately approved and can be suspended or revoked.
- **Device registry:** stores normalized device metadata and private identifier fingerprints, handles duplicate detection and issues opaque ReCheck IDs.
- **Inspection service:** manages versioned checklists, inspection outcomes, technician signatures and evidence references.
- **History service:** appends repair events, corrections, disputes, revocations and ownership/control transfers.
- **Evidence storage:** private object storage for photographs and supporting files, with access control, retention policy and content hashes.
- **PostgreSQL:** source of truth for application records and relational state.
- **Outbox worker:** reliably submits chain transactions and reconciles confirmations without losing application events.
- **Soroban contracts:** issuer authorization and compact record commitments, plus relevant status and transfer events. Contracts should not contain personal data or raw device identifiers.

## 4. Data flow

### 4.1 Device registration

1. An authenticated seller or retailer submits device make, model, variant and identifier details.
2. The API validates the request and checks the actor's permissions.
3. Raw IMEI and serial values, if collected and legally justified, are encrypted at rest in a restricted data store. Duplicate matching uses a keyed HMAC fingerprint with a server held secret, not a plain hash of the identifier.
4. The service creates a random opaque ReCheck device ID and a seller declaration event.
5. The event is committed to PostgreSQL and an outbox item is written in the same database transaction.
6. A worker may anchor a commitment to the chain and store the transaction reference and confirmation state.

### 4.2 Independent inspection

1. An approved technician is assigned or selects an eligible device under policy.
2. The technician performs the versioned inspection checklist and records each result as pass, issue found, not tested or not applicable, with notes and evidence references where appropriate.
3. The server constructs a canonical representation of the report and calculates its cryptographic digest.
4. The technician signs the report digest using an issuer controlled signing key. Key custody, rotation and revocation must be defined before production.
5. The report, signature metadata and evidence references are stored privately. A compact commitment and issuer reference can be anchored through the outbox worker.
6. The public passport displays the inspection scope, issuer, date, result breakdown and integrity verification state.

### 4.3 Passport lookup

1. A QR code resolves to an opaque ReCheck ID, not an IMEI or serial number.
2. The public API returns only fields approved for public disclosure.
3. The client displays source labels, timestamps, record status and the limits of each check.
4. Where a commitment exists, the verifier recomputes the digest from the canonical record and checks it against the anchored commitment. Signature verification is performed against the issuer's authorized public key and its status at the relevant time.

### 4.4 Repairs, disputes and transfers

Repairs, corrections, ownership/control changes and disputes are appended as new events referencing the device and, where applicable, the prior event. A correction must not silently erase the original record. Dispute and revocation states must be visible to passport viewers, subject to privacy and due process rules.

## 5. Proposed data model

The following is a conceptual model; exact fields and constraints should be finalized in the database schema and API specification.

| Entity | Key information |
|---|---|
| User | Authentication subject, account status, timestamps |
| Organization | Retailer or service organization profile and status |
| Membership | User, organization, role and membership status |
| Issuer | Issuer type, public key, approval state, validity and revocation metadata |
| Device | Opaque device ID, make/model/variant, private identifier references, lifecycle status |
| DeviceIdentifier | Encrypted raw identifier where required, keyed HMAC fingerprint, identifier type and access policy |
| DeviceEvent | Device, event type, actor, timestamp, previous event, canonical payload digest |
| Inspection | Device, checklist version, technician issuer, outcome summary, report digest, signature metadata |
| InspectionItem | Check item, result, notes and evidence references |
| EvidenceObject | Private object key, media type, size, digest, uploader and retention metadata |
| RepairRecord | Device, service provider, work summary, date and supporting evidence |
| TransferRecord | Device, transfer type, actor attestations, status and timestamp |
| Dispute | Device/event reference, reason category, status, resolution and audit trail |
| ChainAnchor | Event digest, network, contract, transaction hash, ledger/sequence and confirmation status |
| AuditLog | Actor, action, target, timestamp, request context and outcome |

## 6. Soroban contract responsibilities

The on-chain layer should be deliberately narrow. Candidate responsibilities:

- Maintain authorized issuer identities and their active, suspended or revoked state.
- Register opaque device references where needed, without publishing direct identifiers.
- Anchor cryptographic commitments to canonical registration, inspection and lifecycle event records.
- Preserve event references and relevant status transitions so a later verifier can detect unauthorized mutation or omission.
- Emit events that the application indexer can reconcile with off-chain records.

The contract should not store raw IMEI, serial numbers, names, phone numbers, email addresses, photographs, full reports or other personal data. Avoid putting sensitive or easily correlatable data in transaction metadata or event topics.

A chain transaction is not itself proof that a phone passed an inspection. It proves only that a particular commitment or state transition was recorded under the contract's rules.

## 7. Security and privacy controls

- Encrypt sensitive identifiers and evidence at rest; use TLS in transit.
- Keep encryption and HMAC keys in a managed secret or key management service, with rotation and restricted access.
- Use keyed HMAC for duplicate matching; a plain hash of an IMEI is vulnerable to enumeration.
- Apply least privilege and server side authorization to every write operation.
- Use signed, canonicalized report payloads and versioned schemas to avoid ambiguous digest calculations.
- Protect public passport endpoints against enumeration, scraping and abuse; opaque IDs should be high entropy.
- Validate file type and size, scan uploads, use private buckets and short lived signed URLs for authorized evidence access.
- Record privileged actions, issuer changes, key rotations, disputes and revocations in an auditable log.
- Define retention, deletion, correction, consent and lawful basis policies before collecting personal information.
- Treat compromised issuer keys as an incident: suspend the issuer, record the effective time, investigate affected records and expose relevant warnings.

## 8. Integrity and trust model

ReCheck must communicate exactly what each mechanism proves:

| Mechanism | What it supports | What it does not prove |
|---|---|---|
| Seller declaration | Who submitted a claim and when | That the claim is true |
| Technician signature | A particular key signed a specific report digest | That the technician was honest or performed the checks correctly |
| Hash commitment | The committed record has not changed without detection, assuming secure canonicalization and hashing | That the underlying information was accurate |
| Issuer authorization | The issuer key was recognized under the platform's authorization rules | That the issuer is infallible or independent in every case |
| Device inspection | Findings from the stated checks at the stated time | Future condition, legal title, or absence from every stolen-device database |
| Ownership/control transfer record | That a transfer event was recorded and attested under the workflow | Definitive legal ownership without supporting legal and factual evidence |

## 9. Suggested API boundaries

Example REST resource groups for a future API:

- `POST /v1/devices` — register a device.
- `GET /v1/devices/:recheckId/passport` — public passport view.
- `POST /v1/devices/:recheckId/inspections` — submit an inspection.
- `GET /v1/devices/:recheckId/inspections` — list permitted inspection records.
- `POST /v1/devices/:recheckId/repairs` — append a repair record.
- `POST /v1/devices/:recheckId/transfers` — initiate or attest a transfer.
- `POST /v1/devices/:recheckId/disputes` — raise a dispute.
- `POST /v1/admin/issuers` — review or register an issuer.
- `POST /v1/admin/issuers/:issuerId/revoke` — revoke an issuer.

These are design examples, not active endpoints in the current website.

## 10. Deployment topology

A practical first production topology is:

- Next.js frontend deployed on Vercel.
- API deployed as a separately managed service or compatible serverless deployment.
- Managed PostgreSQL with automated backups and migrations.
- Private S3 compatible object storage for evidence.
- Background worker for outbox processing, chain submission and reconciliation.
- Stellar testnet during development, followed by a reviewed mainnet deployment.
- Centralized logs, metrics, error monitoring, alerting and audit retention.

Production readiness requires threat modelling, contract review, privacy review, backup restoration tests and operational runbooks.
