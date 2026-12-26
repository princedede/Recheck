# ReCheck Product and Engineering Roadmap

This roadmap is a proposed sequence, not a statement that the listed services are already implemented.

## Phase 0 — Website and product definition

- [x] Recover the deployed Next.js website source into this repository.
- [x] Document the product concept and proposed architecture.
- [ ] Replace prototype waitlist interaction with a consent based, production backed signup flow.
- [ ] Add product contact and privacy information.

## Phase 1 — Foundation

- [ ] Confirm user roles, organization model and issuer approval policy.
- [ ] Finalize the PRD, threat model, data classification and retention policy.
- [ ] Implement API service, PostgreSQL schema and migrations.
- [ ] Implement authentication, role based authorization and audit logging.
- [ ] Implement private evidence storage and upload validation.
- [ ] Add automated tests, linting, type checking and CI.

## Phase 2 — Device registration and public passport

- [ ] Implement device registration and opaque ReCheck IDs.
- [ ] Add encrypted identifier handling and keyed HMAC duplicate detection.
- [ ] Implement seller declarations and clear provenance labels.
- [ ] Generate QR codes that resolve to public passport pages.
- [ ] Add privacy filtered passport lookup and anti enumeration controls.

## Phase 3 — Independent inspections

- [ ] Approve technician and retailer issuers.
- [ ] Implement versioned inspection checklists.
- [ ] Capture per item outcomes, notes and evidence.
- [ ] Implement canonical report serialization, issuer signatures and key rotation/revocation.
- [ ] Display inspection scope, issuer, date and limitations on the passport.

## Phase 4 — Lifecycle and trust workflows

- [ ] Append repair and service records.
- [ ] Implement corrections, disputes, review outcomes and revocations.
- [ ] Implement transfer attestations and clear distinction between recorded transfer and legal title.
- [ ] Add administrative review tools and immutable audit history.

## Phase 5 — Stellar and Soroban verification

- [ ] Finalize contract interface and threat model.
- [ ] Implement issuer registry and compact event commitment contracts.
- [ ] Build the transaction outbox, retry and reconciliation worker.
- [ ] Deploy and test on Stellar testnet.
- [ ] Add independent contract review and security testing.
- [ ] Only then plan a mainnet release.

## Phase 6 — Pilot and scale

- [ ] Pilot with used phone retailers, independent technicians and buyers in Nigeria.
- [ ] Measure registration completion, inspection coverage, passport scans and dispute rates.
- [ ] Audit inspection quality and issuer reliability.
- [ ] Improve operational support, fraud monitoring and partner onboarding.
- [ ] Expand to additional device categories or markets only after the smartphone workflow is reliable.

## Release gates

A phase should not be called complete until its acceptance criteria, tests, security checks and operational documentation are met. In particular, a blockchain transaction alone is not an acceptance test for inspection quality or device authenticity.
