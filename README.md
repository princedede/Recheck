# ReCheck

**Every device has a story. Make yours verifiable.**  
*Verify before you buy.*

ReCheck is a consumer protection and device history platform being designed to make the second hand smartphone market more transparent. It gives buyers a clearer view of a device's declared details, independent inspection records, repair history and record provenance before they purchase.

The initial market is used smartphones in Nigeria.

## The problem

A used phone can look fine while hiding faults, prior repairs, identity inconsistencies or an unclear history. Buyers often have to rely on a seller's word, while honest sellers and technicians have limited ways to make their work independently understandable.

ReCheck is designed to bring device declarations, structured inspections and later history updates into a single device passport.

## How ReCheck is intended to work

1. **Register** — a seller or retailer creates a device record and submits its details. Seller supplied information is clearly marked as declared.
2. **Inspect** — an approved independent technician performs a structured inspection and records the checks, results, evidence and limitations.
3. **Verify the record** — the technician signs the inspection record. A cryptographic commitment can be anchored to Stellar/Soroban so later changes to the committed record can be detected.
4. **Review** — a buyer scans a QR code or enters a ReCheck ID to view the device passport and its available history.
5. **Continue the history** — permitted repair, service, dispute and control transfer events can be appended as the device moves through its lifecycle.

## Product principles

- **Evidence over badges:** show what was checked, what passed, what failed, what was not checked and who submitted the information.
- **Clear provenance:** distinguish seller declarations from independent inspections and retailer certifications.
- **Privacy by default:** do not publish raw IMEI, serial numbers, personal information, photos or full inspection reports to a public blockchain.
- **Append rather than silently overwrite:** preserve a traceable history of updates, corrections, revocations and disputes.
- **No false guarantees:** a signature identifies the key that signed a record; a hash commitment supports integrity checking. Neither proves that an inspection was honestly or correctly performed, that a device is genuine, that it is not stolen, or that the seller has legal title.

## Verification language

The product should use explicit record labels such as:

- **Seller declared** — information supplied by a seller or retailer.
- **Independent inspection** — a report submitted by an approved technician.
- **Retailer certified** — a record issued under an authorized retailer identity.

Possible record states include `verified`, `declared`, `partially_verified`, `unverified`, `disputed` and `revoked`. Avoid collapsing these distinctions into a single opaque trust score.

## Current repository status

This repository contains the Next.js marketing and product concept website recovered from the ReCheck Vercel deployment, together with project documentation. The current website is a frontend prototype. Its sample device passport and inspection details are illustrative, and the early access form currently changes local UI state only; it does not submit or store email addresses.

The API, database, authentication, evidence storage, technician workflow, production QR lookup and Soroban contracts described in the architecture are proposed product components, not implemented services in this repository yet.

## Technology in the current website

- Next.js 15
- React 19
- TypeScript
- CSS

## Run locally

Requirements: Node.js 20 or later and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Create a production build with:

```bash
npm run build
npm run start
```

## Repository structure

```text
.
├── app/
│   ├── globals.css       # Website styling
│   ├── layout.tsx        # Root layout and metadata
│   └── page.tsx          # Marketing and product concept page
├── docs/
│   ├── ARCHITECTURE.md   # Proposed system architecture and trust boundaries
│   └── ROADMAP.md        # Suggested implementation phases
├── public/
│   └── favicon.svg
├── .gitignore
├── next.config.ts
├── package.json
├── README.md
└── tsconfig.json
```

## Architecture and roadmap

- [System architecture](docs/ARCHITECTURE.md)
- [Product and engineering roadmap](docs/ROADMAP.md)

## Important limitations

ReCheck is a record and evidence platform, not a guarantee of device condition, authenticity, clean ownership or absence of theft reports. Those claims require appropriate physical checks and authoritative external data sources. The product must communicate the scope, source and date of each check.

## Project

- Website: [ReCheck](https://recheck-princededes-projects.vercel.app)
- Repository: [princedede/ReCheck](https://github.com/princedede/ReCheck)
- Initial focus: used smartphones in Nigeria
