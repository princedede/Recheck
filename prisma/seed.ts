import { PrismaClient } from "@prisma/client";
import {
  encryptSecret,
  generateEd25519Keypair,
  hashPassword,
  hmacFingerprint,
  maskIdentifierLastFour,
} from "../lib/crypto";
import { appendDeviceEvent } from "../lib/events";
import {
  CURRENT_CHECKLIST_VERSION,
  INSPECTION_CHECKLIST_V1,
  deriveInspectionOutcome,
  deriveRecordStateFromOutcome,
} from "../lib/checklist";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding ReCheck Nigeria pilot database...");

  const defaultPass = hashPassword("RecheckPilot2026!");

  // 1. Seed users across every actor role
  const admin = await prisma.user.upsert({
    where: { email: "admin@recheck.ng" },
    update: {},
    create: {
      email: "admin@recheck.ng",
      passwordHash: defaultPass,
      fullName: "Adaeze Okafor",
      phone: "+2348010000001",
      role: "ADMIN",
    },
  });

  const technician = await prisma.user.upsert({
    where: { email: "tech@recheck.ng" },
    update: {},
    create: {
      email: "tech@recheck.ng",
      passwordHash: defaultPass,
      fullName: "Chinedu Eze (Ikeja Diagnostics)",
      phone: "+2348010000002",
      role: "TECHNICIAN",
    },
  });

  const retailer = await prisma.user.upsert({
    where: { email: "retailer@recheck.ng" },
    update: {},
    create: {
      email: "retailer@recheck.ng",
      passwordHash: defaultPass,
      fullName: "Tunde Adeyemi",
      phone: "+2348010000003",
      role: "RETAILER",
    },
  });

  const seller = await prisma.user.upsert({
    where: { email: "seller@recheck.ng" },
    update: {},
    create: {
      email: "seller@recheck.ng",
      passwordHash: defaultPass,
      fullName: "Ngozi Nwosu",
      phone: "+2348010000004",
      role: "SELLER",
    },
  });

  const buyer = await prisma.user.upsert({
    where: { email: "buyer@recheck.ng" },
    update: {},
    create: {
      email: "buyer@recheck.ng",
      passwordHash: defaultPass,
      fullName: "Ibrahim Musa",
      phone: "+2348010000005",
      role: "BUYER",
    },
  });

  // 2. Seed Organizations
  let retailOrg = await prisma.organization.findFirst({
    where: { name: "Computer Village Verified Devices Ltd" },
  });
  if (!retailOrg) {
    retailOrg = await prisma.organization.create({
      data: {
        name: "Computer Village Verified Devices Ltd",
        type: "RETAILER",
        registrationNumber: "RC-NG-442910",
        city: "Ikeja",
        state: "Lagos",
        status: "APPROVED",
      },
    });
    await prisma.membership.create({
      data: {
        userId: retailer.id,
        organizationId: retailOrg.id,
        role: "OWNER",
      },
    });
  }

  let labOrg = await prisma.organization.findFirst({
    where: { name: "Ikeja Independent Device Lab" },
  });
  if (!labOrg) {
    labOrg = await prisma.organization.create({
      data: {
        name: "Ikeja Independent Device Lab",
        type: "INDEPENDENT_LAB",
        registrationNumber: "RC-NG-881204",
        city: "Ikeja",
        state: "Lagos",
        status: "APPROVED",
      },
    });
    await prisma.membership.create({
      data: {
        userId: technician.id,
        organizationId: labOrg.id,
        role: "TECHNICIAN",
      },
    });
  }

  // 3. Seed Approved Issuers with real Ed25519 keypairs
  let techIssuer = await prisma.issuer.findUnique({
    where: { issuerCode: "ISS-TECH-NG01" },
  });
  if (!techIssuer) {
    const keys = generateEd25519Keypair();
    techIssuer = await prisma.issuer.create({
      data: {
        issuerCode: "ISS-TECH-NG01",
        userId: technician.id,
        organizationId: labOrg.id,
        issuerType: "TECHNICIAN",
        displayName: "Chinedu Eze · Ikeja Independent Device Lab",
        publicKeyHex: keys.publicKeyHex,
        encryptedPrivateKey: encryptSecret(keys.privateKeyPem),
        status: "ACTIVE",
        approvedById: admin.id,
        approvedAt: new Date(),
      },
    });
  }

  let retailerIssuer = await prisma.issuer.findUnique({
    where: { issuerCode: "ISS-RET-NG01" },
  });
  if (!retailerIssuer) {
    const keys = generateEd25519Keypair();
    retailerIssuer = await prisma.issuer.create({
      data: {
        issuerCode: "ISS-RET-NG01",
        userId: retailer.id,
        organizationId: retailOrg.id,
        issuerType: "RETAILER",
        displayName: "Computer Village Verified Devices Ltd",
        publicKeyHex: keys.publicKeyHex,
        encryptedPrivateKey: encryptSecret(keys.privateKeyPem),
        status: "ACTIVE",
        approvedById: admin.id,
        approvedAt: new Date(),
      },
    });
  }

  // 4. Seed Sample Device 1: RC-8F2K-19QX (iPhone 13 Pro — Independently Inspected + Repair History)
  const sampleId1 = "RC-8F2K-19QX";
  const existing1 = await prisma.device.findUnique({
    where: { recheckId: sampleId1 },
  });
  if (!existing1) {
    await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({
        data: {
          recheckId: sampleId1,
          make: "Apple",
          model: "iPhone 13 Pro",
          variant: "Global Unlocked (A2638)",
          storageGb: 256,
          color: "Sierra Blue",
          releaseYear: 2021,
          declaredCondition: "UK Used · Grade A (minor bezel scuffs)",
          declaredNotes:
            "Factory unlocked, battery serviced at authorized center in 2025, clean reset.",
          provenanceLabel: "RETAILER_CERTIFIED",
          recordState: "DECLARED",
          ownerUserId: retailer.id,
          organizationId: retailOrg!.id,
        },
      });

      const imei1 = "356789112233445";
      await tx.deviceIdentifier.create({
        data: {
          deviceId: device.id,
          identifierType: "IMEI",
          encryptedValue: encryptSecret(imei1),
          hmacFingerprint: hmacFingerprint(imei1, "IMEI"),
          lastFourHint: maskIdentifierLastFour(imei1),
        },
      });

      await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "REGISTERED",
        provenanceLabel: "RETAILER_CERTIFIED",
        actorUserId: retailer.id,
        issuer: retailerIssuer,
        data: {
          make: device.make,
          model: device.model,
          storageGb: device.storageGb,
          color: device.color,
          declaredCondition: device.declaredCondition,
        },
      });

      // Add a documented repair event
      const { event: repairEvent } = await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "REPAIR_LOGGED",
        provenanceLabel: "RETAILER_CERTIFIED",
        actorUserId: retailer.id,
        issuer: retailerIssuer,
        data: {
          serviceProviderName: "Ikeja Micro-Soldering & Battery Clinic",
          workSummary: "Replaced aged cell with OEM-spec lithium-ion battery and resealed frame gasket.",
          partsReplaced: "Battery cell + waterproof adhesive gasket",
          warrantyDays: 90,
        },
      });

      await tx.repairRecord.create({
        data: {
          deviceId: device.id,
          eventId: repairEvent.id,
          issuerId: retailerIssuer!.id,
          serviceProviderName: "Ikeja Micro-Soldering & Battery Clinic",
          workSummary:
            "Replaced aged cell with OEM-spec lithium-ion battery and resealed frame gasket.",
          partsReplaced: "Battery cell + waterproof adhesive gasket",
          warrantyDays: 90,
        },
      });

      // Add signed independent inspection
      const items = INSPECTION_CHECKLIST_V1.map((tpl) => {
        if (tpl.categoryKey === "battery_charging") {
          return {
            ...tpl,
            result: "PASS" as const,
            notes: "91% measured capacity, 20W USB-PD charge draw stable at 18.4W.",
            evidenceIds: [],
          };
        }
        if (tpl.categoryKey === "chassis_moisture") {
          return {
            ...tpl,
            result: "NOT_TESTED" as const,
            notes: "External LCI white; internal board was not opened to preserve water seal.",
            evidenceIds: [],
          };
        }
        return {
          ...tpl,
          result: "PASS" as const,
          notes: "Verified during bench test in Ikeja lab.",
          evidenceIds: [],
        };
      });

      const overallOutcome = deriveInspectionOutcome(items.map((i) => i.result));
      const { event: inspEvent, payloadDigest, signatureHex } =
        await appendDeviceEvent({
          tx,
          deviceId: device.id,
          recheckId: device.recheckId,
          eventType: "INSPECTED",
          provenanceLabel: "INDEPENDENT_INSPECTION",
          actorUserId: technician.id,
          issuer: techIssuer,
          data: {
            checklistVersion: CURRENT_CHECKLIST_VERSION,
            overallOutcome,
            summaryNotes:
              "All primary hardware systems passed functional checks on MTN/Airtel 4G/5G, Face ID, True Tone, and cameras. Battery shows 91% health following prior replacement.",
            limitations:
              "Non-invasive bench inspection only; housing was not opened to inspect internal motherboard soldering. Does not verify legal title or international carrier blacklist databases outside Nigeria.",
            items: items.map((i) => ({
              categoryKey: i.categoryKey,
              label: i.label,
              result: i.result,
              notes: i.notes,
              evidenceIds: i.evidenceIds,
            })),
          },
        });

      await tx.inspection.create({
        data: {
          deviceId: device.id,
          eventId: inspEvent.id,
          issuerId: techIssuer!.id,
          checklistVersion: CURRENT_CHECKLIST_VERSION,
          overallOutcome,
          summaryNotes:
            "All primary hardware systems passed functional checks on MTN/Airtel 4G/5G, Face ID, True Tone, and cameras. Battery shows 91% health following prior replacement.",
          limitations:
            "Non-invasive bench inspection only; housing was not opened to inspect internal motherboard soldering. Does not verify legal title or international carrier blacklist databases outside Nigeria.",
          reportDigest: payloadDigest,
          signatureHex: signatureHex || "",
          issuerPublicKeyHex: techIssuer!.publicKeyHex,
          items: { create: items },
        },
      });

      await tx.device.update({
        where: { id: device.id },
        data: { recordState: deriveRecordStateFromOutcome(overallOutcome) },
      });
    }, { maxWait: 10000, timeout: 30000 });
  }

  // 5. Seed Sample Device 2: RC-4M9V-72KP (Samsung Galaxy S23 Ultra — Fully Verified)
  const sampleId2 = "RC-4M9V-72KP";
  const existing2 = await prisma.device.findUnique({
    where: { recheckId: sampleId2 },
  });
  if (!existing2) {
    await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({
        data: {
          recheckId: sampleId2,
          make: "Samsung",
          model: "Galaxy S23 Ultra",
          variant: "Dual SIM (SM-S918B)",
          storageGb: 512,
          color: "Phantom Black",
          releaseYear: 2023,
          declaredCondition: "Clean Nigerian Used · Original S-Pen included",
          declaredNotes: "Original screen and battery, box and purchase receipt available offline.",
          provenanceLabel: "SELLER_DECLARED",
          recordState: "DECLARED",
          ownerUserId: seller.id,
        },
      });

      const imei2 = "359123445566778";
      await tx.deviceIdentifier.create({
        data: {
          deviceId: device.id,
          identifierType: "IMEI",
          encryptedValue: encryptSecret(imei2),
          hmacFingerprint: hmacFingerprint(imei2, "IMEI"),
          lastFourHint: maskIdentifierLastFour(imei2),
        },
      });

      await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "REGISTERED",
        provenanceLabel: "SELLER_DECLARED",
        actorUserId: seller.id,
        data: {
          make: device.make,
          model: device.model,
          storageGb: device.storageGb,
          color: device.color,
          declaredCondition: device.declaredCondition,
        },
      });

      const items = INSPECTION_CHECKLIST_V1.map((tpl) => ({
        ...tpl,
        result: "PASS" as const,
        notes: "Tested and verified without defect.",
        evidenceIds: [],
      }));

      const { event: inspEvent, payloadDigest, signatureHex } =
        await appendDeviceEvent({
          tx,
          deviceId: device.id,
          recheckId: device.recheckId,
          eventType: "INSPECTED",
          provenanceLabel: "INDEPENDENT_INSPECTION",
          actorUserId: technician.id,
          issuer: techIssuer,
          data: {
            checklistVersion: CURRENT_CHECKLIST_VERSION,
            overallOutcome: "VERIFIED",
            summaryNotes:
              "All 7 inspection categories passed including 200MP main sensor, 10x periscope zoom, S-Pen Bluetooth latency, ultrasonic fingerprint, and 45W super-fast charging.",
            limitations:
              "Reflects physical state at the date of inspection only. Does not certify legal ownership.",
            items: items.map((i) => ({
              categoryKey: i.categoryKey,
              label: i.label,
              result: i.result,
              notes: i.notes,
              evidenceIds: i.evidenceIds,
            })),
          },
        });

      await tx.inspection.create({
        data: {
          deviceId: device.id,
          eventId: inspEvent.id,
          issuerId: techIssuer!.id,
          checklistVersion: CURRENT_CHECKLIST_VERSION,
          overallOutcome: "VERIFIED",
          summaryNotes:
            "All 7 inspection categories passed including 200MP main sensor, 10x periscope zoom, S-Pen Bluetooth latency, ultrasonic fingerprint, and 45W super-fast charging.",
          limitations:
            "Reflects physical state at the date of inspection only. Does not certify legal ownership.",
          reportDigest: payloadDigest,
          signatureHex: signatureHex || "",
          issuerPublicKeyHex: techIssuer!.publicKeyHex,
          items: { create: items },
        },
      });

      await tx.device.update({
        where: { id: device.id },
        data: { recordState: "VERIFIED" },
      });
    }, { maxWait: 10000, timeout: 30000 });
  }

  // 6. Seed Sample Device 3: RC-9T3D-55WN (iPhone 12 — Seller Declared only, pending inspection)
  const sampleId3 = "RC-9T3D-55WN";
  const existing3 = await prisma.device.findUnique({
    where: { recheckId: sampleId3 },
  });
  if (!existing3) {
    await prisma.$transaction(async (tx) => {
      const device = await tx.device.create({
        data: {
          recheckId: sampleId3,
          make: "Apple",
          model: "iPhone 12",
          variant: "Unlocked",
          storageGb: 128,
          color: "Pacific Blue",
          releaseYear: 2020,
          declaredCondition: "Fair · Screen replaced once",
          declaredNotes: "Awaiting technician inspection slot in Yaba.",
          provenanceLabel: "SELLER_DECLARED",
          recordState: "DECLARED",
          ownerUserId: seller.id,
        },
      });

      await appendDeviceEvent({
        tx,
        deviceId: device.id,
        recheckId: device.recheckId,
        eventType: "REGISTERED",
        provenanceLabel: "SELLER_DECLARED",
        actorUserId: seller.id,
        data: {
          make: device.make,
          model: device.model,
          storageGb: device.storageGb,
          color: device.color,
          declaredCondition: device.declaredCondition,
        },
      });
    }, { maxWait: 10000, timeout: 30000 });
  }

  console.log("Seed complete!");
  console.log("Demo accounts (password: RecheckPilot2026!):");
  console.log(" - Admin:      admin@recheck.ng");
  console.log(" - Technician: tech@recheck.ng (Approved issuer ISS-TECH-NG01)");
  console.log(" - Retailer:   retailer@recheck.ng (Approved issuer ISS-RET-NG01)");
  console.log(" - Seller:     seller@recheck.ng");
  console.log(" - Buyer:      buyer@recheck.ng");
  console.log("Sample Passports: RC-8F2K-19QX, RC-4M9V-72KP, RC-9T3D-55WN");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
