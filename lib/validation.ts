import { z } from "zod";

export const waitlistSchema = z.object({
  email: z.string().trim().email("Enter a valid email address.").max(180),
  role: z.enum(["buyer", "seller", "retailer", "technician"]).default("buyer"),
  city: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(500).optional(),
  consentGiven: z
    .boolean()
    .refine((v) => v === true, "Please confirm consent to receive pilot updates."),
});

export const registerUserSchema = z.object({
  email: z.string().trim().email().max(180),
  password: z.string().min(8, "Password must be at least 8 characters.").max(128),
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(32).optional(),
  role: z.enum(["BUYER", "SELLER", "RETAILER", "TECHNICIAN"]).default("BUYER"),
  organizationName: z.string().trim().max(140).optional(),
  city: z.string().trim().max(80).optional(),
  state: z.string().trim().max(80).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const registerDeviceSchema = z.object({
  make: z.string().trim().min(1).max(60),
  model: z.string().trim().min(1).max(100),
  variant: z.string().trim().max(80).optional(),
  storageGb: z.coerce.number().int().min(8).max(4096).optional(),
  color: z.string().trim().max(40).optional(),
  releaseYear: z.coerce.number().int().min(2012).max(2030).optional(),
  declaredCondition: z.string().trim().min(2).max(120),
  declaredNotes: z.string().trim().max(1000).optional(),
  imei: z
    .string()
    .trim()
    .regex(/^[0-9\s-]{14,20}$/, "IMEI must be 14–17 digits.")
    .optional()
    .or(z.literal("")),
  serialNumber: z.string().trim().min(5).max(40).optional().or(z.literal("")),
});

export const inspectionItemSchema = z.object({
  categoryKey: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(100),
  description: z.string().trim().min(1).max(300),
  result: z.enum(["PASS", "ISSUE_FOUND", "NOT_TESTED", "NOT_APPLICABLE"]),
  notes: z.string().trim().max(500).optional(),
  evidenceIds: z.array(z.string().trim()).max(10).optional().default([]),
});

export const submitInspectionSchema = z.object({
  checklistVersion: z.string().trim().default("v1.0"),
  summaryNotes: z.string().trim().min(5).max(2000),
  limitations: z.string().trim().min(5).max(1000),
  items: z.array(inspectionItemSchema).min(3).max(20),
});

export const repairRecordSchema = z.object({
  serviceProviderName: z.string().trim().min(2).max(140),
  workSummary: z.string().trim().min(5).max(1500),
  partsReplaced: z.string().trim().max(500).optional(),
  warrantyDays: z.coerce.number().int().min(0).max(1825).optional(),
  repairedAt: z.string().datetime().optional(),
});

export const transferInitiateSchema = z.object({
  toEmail: z.string().trim().email("Enter the recipient's email address."),
  transferType: z.enum(["SALE", "TRADE_IN", "CONSIGNMENT", "GIFT"]).default("SALE"),
  sellerAttestation: z
    .string()
    .trim()
    .min(5, "Provide a brief handover attestation.")
    .max(600),
});

export const transferRespondSchema = z.object({
  action: z.enum(["ACCEPT", "CANCEL"]),
  buyerAttestation: z.string().trim().max(600).optional(),
});

export const disputeCreateSchema = z.object({
  targetEventId: z.string().trim().optional(),
  reporterEmail: z.string().trim().email().max(180).optional(),
  reasonCategory: z.enum([
    "CONDITION_MISMATCH",
    "UNDISCLOSED_REPAIR",
    "IDENTIFIER_CONCERN",
    "ISSUER_MISCONDUCT",
    "OTHER",
  ]),
  description: z.string().trim().min(10, "Describe the concern in at least 10 characters.").max(2000),
});

export const disputeResolveSchema = z.object({
  status: z.enum(["UNDER_REVIEW", "RESOLVED", "DISMISSED"]),
  resolutionNotes: z.string().trim().min(5).max(1500),
  revokeRecord: z.boolean().optional().default(false),
});

export const adminCreateIssuerSchema = z.object({
  userEmail: z.string().trim().email(),
  issuerType: z.enum(["TECHNICIAN", "RETAILER"]),
  displayName: z.string().trim().min(2).max(140),
  organizationId: z.string().trim().optional(),
  autoApprove: z.boolean().optional().default(true),
});

export const adminIssuerStatusSchema = z.object({
  action: z.enum(["APPROVE", "SUSPEND", "REVOKE", "ROTATE_KEY"]),
  reason: z.string().trim().max(500).optional(),
});
