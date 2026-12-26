export interface ChecklistTemplateItem {
  categoryKey: string;
  label: string;
  description: string;
}

export const CURRENT_CHECKLIST_VERSION = "v1.0";

export const INSPECTION_CHECKLIST_V1: ChecklistTemplateItem[] = [
  {
    categoryKey: "display_touch",
    label: "Display & touch",
    description: "Screen glass, dead pixels, True Tone / brightness, and multi-touch responsiveness",
  },
  {
    categoryKey: "battery_charging",
    label: "Battery condition",
    description: "Battery maximum capacity / cycle health, charging stability, and thermal behaviour",
  },
  {
    categoryKey: "cameras_audio",
    label: "Cameras & audio",
    description: "Front/rear lenses, autofocus, flash, earpiece, loudspeakers, and microphones",
  },
  {
    categoryKey: "connectivity_network",
    label: "Connectivity & SIM lock",
    description: "Wi-Fi, Bluetooth, GPS, mobile cellular bands (Nigerian carriers), and SIM lock status",
  },
  {
    categoryKey: "buttons_ports",
    label: "Buttons, ports & biometrics",
    description: "Power, volume, mute switch, charging port fit, and Face ID / Touch ID / fingerprint sensor",
  },
  {
    categoryKey: "device_identity",
    label: "Device identity & activation",
    description: "Model number, storage match, IMEI consistency with settings/tray, and Find My / FRP reset state",
  },
  {
    categoryKey: "chassis_moisture",
    label: "Chassis & liquid indicators",
    description: "Frame integrity, back glass condition, port corrosion, and visible liquid contact indicators",
  },
];

export const PROVENANCE_LABELS: Record<
  string,
  { label: string; description: string }
> = {
  SELLER_DECLARED: {
    label: "Seller declared",
    description:
      "Information supplied by a seller or retailer. Confirmed who submitted it and when, not independently verified.",
  },
  INDEPENDENT_INSPECTION: {
    label: "Independent inspection",
    description:
      "Structured checklist report signed by an approved independent technician under their issuer key.",
  },
  RETAILER_CERTIFIED: {
    label: "Retailer certified",
    description:
      "Record issued under an authorized retail organization identity.",
  },
  SYSTEM_ADMIN: {
    label: "Platform moderation",
    description:
      "Dispute review or issuer status action recorded by an audited ReCheck administrator.",
  },
};

export const RECORD_STATE_META: Record<
  string,
  { label: string; tone: "verified" | "partial" | "neutral" | "warn" | "danger"; summary: string }
> = {
  VERIFIED: {
    label: "Verified",
    tone: "verified",
    summary:
      "An approved independent technician inspected all required categories with no unresolved issues.",
  },
  PARTIALLY_VERIFIED: {
    label: "Partially verified",
    tone: "partial",
    summary:
      "An inspection was recorded, but one or more checks were not tested or flagged issues requiring attention.",
  },
  DECLARED: {
    label: "Declared",
    tone: "neutral",
    summary:
      "Only seller-declared registration details exist so far; no independent inspection has been recorded yet.",
  },
  UNVERIFIED: {
    label: "Unverified",
    tone: "neutral",
    summary: "Available records could not be independently verified.",
  },
  DISPUTED: {
    label: "Disputed",
    tone: "warn",
    summary:
      "An open buyer or stakeholder dispute is currently under review for this device.",
  },
  REVOKED: {
    label: "Revoked",
    tone: "danger",
    summary:
      "A core record or its signing issuer was revoked. Do not rely on revoked claims.",
  },
};

export function deriveInspectionOutcome(
  results: Array<"PASS" | "ISSUE_FOUND" | "NOT_TESTED" | "NOT_APPLICABLE">
): "VERIFIED" | "PARTIALLY_VERIFIED" | "ISSUES_FOUND" {
  const hasIssue = results.some((r) => r === "ISSUE_FOUND");
  const hasNotTested = results.some((r) => r === "NOT_TESTED");
  if (hasIssue) return "ISSUES_FOUND";
  if (hasNotTested) return "PARTIALLY_VERIFIED";
  return "VERIFIED";
}

export function deriveRecordStateFromOutcome(
  outcome: "VERIFIED" | "PARTIALLY_VERIFIED" | "ISSUES_FOUND"
): "VERIFIED" | "PARTIALLY_VERIFIED" {
  return outcome === "VERIFIED" ? "VERIFIED" : "PARTIALLY_VERIFIED";
}
