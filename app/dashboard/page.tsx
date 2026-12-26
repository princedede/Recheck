"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { INSPECTION_CHECKLIST_V1 } from "@/lib/checklist";

interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  role: "BUYER" | "SELLER" | "RETAILER" | "TECHNICIAN" | "ADMIN";
  issuers: Array<{
    id: string;
    issuerCode: string;
    issuerType: string;
    displayName: string;
    publicKeyHex: string;
    keyVersion: number;
    status: string;
  }>;
  organizations: Array<{
    id: string;
    name: string;
    city: string;
    state: string;
    status: string;
  }>;
}

interface DeviceRow {
  id: string;
  recheckId: string;
  make: string;
  model: string;
  variant: string | null;
  storageGb: number | null;
  color: string | null;
  declaredCondition: string;
  provenanceLabel: string;
  recordState: string;
  ownerUserId: string;
  owner: { id: string; fullName: string; email: string; role: string };
  identifiers: Array<{ id: string; identifierType: string; lastFourHint: string }>;
  transfers: Array<{
    id: string;
    toEmail: string;
    transferType: string;
    sellerAttestation: string;
    status: string;
  }>;
  _count: { events: number; inspections: number; repairs: number; disputes: number };
}

interface AdminIssuer {
  id: string;
  issuerCode: string;
  issuerType: string;
  displayName: string;
  publicKeyHex: string;
  keyVersion: number;
  status: string;
  onChainTxHash: string | null;
  user: { fullName: string; email: string };
  counts: { inspections: number; repairs: number };
}

interface AdminDispute {
  id: string;
  reasonCategory: string;
  description: string;
  status: string;
  reporterEmail: string;
  resolutionNotes: string | null;
  createdAt: string;
  device: { recheckId: string; make: string; model: string; recordState: string };
}

interface AuditEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  outcome: string;
  createdAt: string;
  actor: { fullName: string; email: string; role: string } | null;
}

interface AnchorEntry {
  id: string;
  eventDigest: string;
  network: string;
  contractId: string | null;
  txHash: string | null;
  ledgerSequence: number | null;
  status: string;
  attempts: number;
  lastError: string | null;
  device: { recheckId: string; make: string; model: string };
  deviceEvent: { sequenceNumber: number; eventType: string };
}

interface WaitlistRow {
  id: string;
  email: string;
  role: string;
  city: string | null;
  createdAt: string;
}

type TabKey = "devices" | "register" | "inspect" | "admin";

export default function DashboardPage() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("devices");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [issuers, setIssuers] = useState<AdminIssuer[]>([]);
  const [disputes, setDisputes] = useState<AdminDispute[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditEntry[]>([]);
  const [anchors, setAnchors] = useState<AnchorEntry[]>([]);
  const [stellarMeta, setStellarMeta] = useState<{
    network: string;
    contractId: string | null;
    isWriteConfigured: boolean;
  } | null>(null);
  const [waitlist, setWaitlist] = useState<WaitlistRow[]>([]);

  // Register device form
  const [devForm, setDevForm] = useState({
    make: "Apple",
    model: "",
    variant: "",
    storageGb: "256",
    color: "",
    releaseYear: "2023",
    declaredCondition: "UK Used · Grade A",
    declaredNotes: "",
    imei: "",
    serialNumber: "",
  });

  // Quick action drawer (repair / transfer)
  const [activeAction, setActiveAction] = useState<{
    recheckId: string;
    mode: "repair" | "transfer";
  } | null>(null);
  const [repairForm, setRepairForm] = useState({
    serviceProviderName: "",
    workSummary: "",
    partsReplaced: "",
    warrantyDays: "90",
  });
  const [transferForm, setTransferForm] = useState({
    toEmail: "",
    transferType: "SALE",
    sellerAttestation: "Handed over device after buyer verified passport and physical hardware.",
  });

  // Inspection checklist form
  const [inspDeviceId, setInspDeviceId] = useState("");
  const [inspSummary, setInspSummary] = useState("");
  const [inspLimitations, setInspLimitations] = useState(
    "Non-invasive functional bench check only. Housing was not opened; does not verify legal title or external theft registries."
  );
  const [inspItems, setInspItems] = useState(
    INSPECTION_CHECKLIST_V1.map((item) => ({
      ...item,
      result: "PASS" as "PASS" | "ISSUE_FOUND" | "NOT_TESTED" | "NOT_APPLICABLE",
      notes: "",
      evidenceIds: [] as string[],
    }))
  );
  const [uploadedEvidence, setUploadedEvidence] = useState<
    Array<{ id: string; fileName: string; sha256Digest: string }>
  >([]);
  const [busy, setBusy] = useState(false);

  // Admin issuer creation
  const [newIssuerEmail, setNewIssuerEmail] = useState("");
  const [newIssuerName, setNewIssuerName] = useState("");
  const [newIssuerType, setNewIssuerType] = useState<"TECHNICIAN" | "RETAILER">("TECHNICIAN");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const meRes = await fetch("/api/v1/auth/me");
      const meData = await meRes.json();
      const u: UserProfile | null = meData.user ?? null;
      setUser(u);

      if (!u) {
        setLoading(false);
        return;
      }

      const devRes = await fetch("/api/v1/devices");
      if (devRes.ok) {
        const d = await devRes.json();
        setDevices(d.devices || []);
        if (!inspDeviceId && d.devices?.length > 0) {
          setInspDeviceId(d.devices[0].recheckId);
        }
      }

      if (u.role === "ADMIN") {
        const [issRes, dispRes, audRes, waitRes] = await Promise.all([
          fetch("/api/v1/admin/issuers"),
          fetch("/api/v1/admin/disputes"),
          fetch("/api/v1/admin/audit"),
          fetch("/api/v1/waitlist"),
        ]);
        if (issRes.ok) setIssuers((await issRes.json()).issuers || []);
        if (dispRes.ok) setDisputes((await dispRes.json()).disputes || []);
        if (audRes.ok) {
          const aud = await audRes.json();
          setAuditLogs(aud.logs || []);
          setAnchors(aud.anchors || []);
          setStellarMeta(aud.stellar || null);
        }
        if (waitRes.ok) setWaitlist((await waitRes.json()).entries || []);
      }
    } catch {
      setNotice({ type: "error", text: "Failed to load workspace data." });
    } finally {
      setLoading(false);
    }
  }, [inspDeviceId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleRegisterDevice(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const res = await fetch("/api/v1/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...devForm,
          storageGb: devForm.storageGb ? Number(devForm.storageGb) : undefined,
          releaseYear: devForm.releaseYear ? Number(devForm.releaseYear) : undefined,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Could not register device." });
      } else {
        setNotice({
          type: "success",
          text: `Device registered! Opaque Passport ID: ${body.recheckId} (Outbox status: ${body.anchorStatus})`,
        });
        setDevForm({
          ...devForm,
          model: "",
          variant: "",
          color: "",
          declaredNotes: "",
          imei: "",
          serialNumber: "",
        });
        setTab("devices");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUploadEvidence(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !inspDeviceId) return;
    setNotice(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("recheckId", inspDeviceId);
      fd.append("caption", `Inspection evidence — ${file.name}`);
      const res = await fetch("/api/v1/evidence", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Evidence upload failed." });
      } else {
        setUploadedEvidence((prev) => [...prev, body.evidence]);
        setNotice({
          type: "success",
          text: `Uploaded ${body.evidence.fileName} (SHA-256: ${body.evidence.sha256Digest.slice(0, 12)}…)`,
        });
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitInspection(e: React.FormEvent) {
    e.preventDefault();
    if (!inspDeviceId) return;
    setNotice(null);
    setBusy(true);
    try {
      const evidenceIds = uploadedEvidence.map((ev) => ev.id);
      const itemsWithEvidence = inspItems.map((it, idx) => ({
        ...it,
        evidenceIds: idx === 0 ? evidenceIds : it.evidenceIds,
      }));
      const res = await fetch(
        `/api/v1/devices/${encodeURIComponent(inspDeviceId)}/inspections`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            checklistVersion: "v1.0",
            summaryNotes: inspSummary,
            limitations: inspLimitations,
            items: itemsWithEvidence,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Inspection submission failed." });
      } else {
        setNotice({
          type: "success",
          text: `Inspection signed with Ed25519! Digest: ${body.eventDigest.slice(0, 18)}…`,
        });
        setInspSummary("");
        setUploadedEvidence([]);
        setTab("devices");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleLogRepair(e: React.FormEvent) {
    e.preventDefault();
    if (!activeAction) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/devices/${encodeURIComponent(activeAction.recheckId)}/repairs`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...repairForm,
            warrantyDays: repairForm.warrantyDays
              ? Number(repairForm.warrantyDays)
              : undefined,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Failed to log repair." });
      } else {
        setNotice({
          type: "success",
          text: `Repair record appended to ${activeAction.recheckId}.`,
        });
        setActiveAction(null);
        setRepairForm({
          serviceProviderName: "",
          workSummary: "",
          partsReplaced: "",
          warrantyDays: "90",
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleInitiateTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!activeAction) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/devices/${encodeURIComponent(activeAction.recheckId)}/transfers`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(transferForm),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Failed to initiate transfer." });
      } else {
        setNotice({
          type: "success",
          text: `Control transfer initiated to ${transferForm.toEmail}. Recipient can accept from their workspace.`,
        });
        setActiveAction(null);
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRespondTransfer(
    recheckId: string,
    transferId: string,
    action: "ACCEPT" | "CANCEL"
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/devices/${encodeURIComponent(recheckId)}/transfers`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transferId, action }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Transfer action failed." });
      } else {
        setNotice({
          type: "success",
          text:
            action === "ACCEPT"
              ? `Passport control for ${recheckId} accepted and appended.`
              : `Transfer for ${recheckId} cancelled.`,
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleIssuerAction(
    issuerId: string,
    action: "APPROVE" | "SUSPEND" | "REVOKE" | "ROTATE_KEY"
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/v1/admin/issuers/${issuerId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Issuer update failed." });
      } else {
        setNotice({
          type: "success",
          text: `Issuer ${body.issuer.issuerCode}: ${action} completed.`,
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateIssuer(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/issuers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userEmail: newIssuerEmail,
          displayName: newIssuerName,
          issuerType: newIssuerType,
          autoApprove: true,
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Issuer creation failed." });
      } else {
        setNotice({
          type: "success",
          text: `Approved issuer ${body.issuer.issuerCode} created.`,
        });
        setNewIssuerEmail("");
        setNewIssuerName("");
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResolveDispute(
    recheckId: string,
    disputeId: string,
    status: "RESOLVED" | "DISMISSED",
    revokeRecord: boolean
  ) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch(
        `/api/v1/devices/${encodeURIComponent(recheckId)}/disputes`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            disputeId,
            status,
            revokeRecord,
            resolutionNotes: revokeRecord
              ? "Admin verified discrepancy and revoked affected device passport record."
              : `Admin reviewed evidence and marked dispute ${status.toLowerCase()}.`,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Could not update dispute." });
      } else {
        setNotice({
          type: "success",
          text: `Dispute updated. Device state is now ${body.recordState}.`,
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleProcessOutbox() {
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/outbox/process", { method: "POST" });
      const body = await res.json();
      if (!res.ok) {
        setNotice({ type: "error", text: body.error || "Outbox run failed." });
      } else {
        setNotice({
          type: "success",
          text: body.skippedReason
            ? `Outbox skipped: ${body.skippedReason}`
            : `Outbox processed ${body.processed} item(s): ${body.confirmed} confirmed on Stellar ${body.network}, ${body.failed} failed.`,
        });
        await loadData();
      }
    } finally {
      setBusy(false);
    }
  }

  const activeIssuer = user?.issuers.find((i) => i.status === "ACTIVE") ?? null;
  const canRegisterDevice =
    user?.role === "SELLER" || user?.role === "RETAILER" || user?.role === "ADMIN";
  const canInspect =
    user?.role === "TECHNICIAN" ||
    user?.role === "RETAILER" ||
    user?.role === "ADMIN";

  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="app-main wrap">
        {loading ? (
          <div className="rc-card">
            <p className="rc-mono">Loading workspace…</p>
          </div>
        ) : !user ? (
          <div className="rc-card rc-stack" style={{ maxWidth: 560, margin: "0 auto" }}>
            <div className="section-kicker" style={{ marginBottom: 0 }}>
              AUTHENTICATION REQUIRED
            </div>
            <h1 style={{ fontSize: 32, margin: 0 }}>Sign in to open your workspace</h1>
            <p className="rc-sub">
              Sellers, retailers, independent technicians, and administrators
              manage devices, checklists, transfers, and Soroban commitments
              from here. Public passport lookups remain open to everyone.
            </p>
            <div className="rc-row">
              <Link href="/login" className="btn-solid">
                Sign in ↗
              </Link>
              <Link href="/register" className="btn-ghost">
                Create account
              </Link>
              <Link href="/passport" className="btn-ghost">
                Public passport lookup
              </Link>
            </div>
          </div>
        ) : (
          <div className="rc-stack">
            <div className="rc-page-head">
              <div>
                <div className="section-kicker">
                  {user.role} WORKSPACE · {user.email}
                </div>
                <h1>Welcome, {user.fullName}</h1>
                <p className="rc-sub">
                  {activeIssuer
                    ? `Active signing issuer: ${activeIssuer.issuerCode} (Ed25519 key v${activeIssuer.keyVersion})`
                    : user.issuers.length > 0
                      ? `Issuer status: ${user.issuers[0].status} (${user.issuers[0].issuerCode})`
                      : "Register devices, track history, accept transfers, and inspect verified passports."}
                </p>
              </div>
              <Link href="/passport" className="btn-ghost">
                Public passport lookup ↗
              </Link>
            </div>

            {notice && (
              <div
                className={`rc-alert ${
                  notice.type === "success" ? "rc-alert-success" : "rc-alert-error"
                }`}
              >
                {notice.text}
              </div>
            )}

            <div className="rc-tabs">
              <button
                type="button"
                className={`rc-tab ${tab === "devices" ? "active" : ""}`}
                onClick={() => setTab("devices")}
              >
                Devices &amp; History ({devices.length})
              </button>
              {canRegisterDevice && (
                <button
                  type="button"
                  className={`rc-tab ${tab === "register" ? "active" : ""}`}
                  onClick={() => setTab("register")}
                >
                  + Register Device
                </button>
              )}
              {canInspect && (
                <button
                  type="button"
                  className={`rc-tab ${tab === "inspect" ? "active" : ""}`}
                  onClick={() => setTab("inspect")}
                >
                  Technician Inspection
                </button>
              )}
              {user.role === "ADMIN" && (
                <button
                  type="button"
                  className={`rc-tab ${tab === "admin" ? "active" : ""}`}
                  onClick={() => setTab("admin")}
                >
                  Admin &amp; Stellar Outbox
                </button>
              )}
            </div>

            {/* TAB 1: DEVICES & HISTORY */}
            {tab === "devices" && (
              <div className="rc-stack">
                {activeAction && (
                  <div className="rc-card">
                    <div className="rc-between" style={{ marginBottom: 14 }}>
                      <h3 style={{ margin: 0 }}>
                        {activeAction.mode === "repair"
                          ? `Append Repair Record — ${activeAction.recheckId}`
                          : `Initiate Control Transfer — ${activeAction.recheckId}`}
                      </h3>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => setActiveAction(null)}
                      >
                        Close ✕
                      </button>
                    </div>

                    {activeAction.mode === "repair" ? (
                      <form className="rc-stack" onSubmit={handleLogRepair}>
                        <div className="rc-grid-2">
                          <div className="rc-field">
                            <label>Service center / technician name</label>
                            <input
                              className="rc-input"
                              required
                              value={repairForm.serviceProviderName}
                              onChange={(e) =>
                                setRepairForm({
                                  ...repairForm,
                                  serviceProviderName: e.target.value,
                                })
                              }
                              placeholder="e.g. Ikeja Micro-Soldering Clinic"
                            />
                          </div>
                          <div className="rc-field">
                            <label>Warranty (days, optional)</label>
                            <input
                              className="rc-input"
                              type="number"
                              value={repairForm.warrantyDays}
                              onChange={(e) =>
                                setRepairForm({
                                  ...repairForm,
                                  warrantyDays: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>
                        <div className="rc-field">
                          <label>Parts replaced (optional)</label>
                          <input
                            className="rc-input"
                            value={repairForm.partsReplaced}
                            onChange={(e) =>
                              setRepairForm({
                                ...repairForm,
                                partsReplaced: e.target.value,
                              })
                            }
                            placeholder="e.g. OEM OLED display assembly"
                          />
                        </div>
                        <div className="rc-field">
                          <label>Work summary</label>
                          <textarea
                            className="rc-textarea"
                            required
                            minLength={5}
                            value={repairForm.workSummary}
                            onChange={(e) =>
                              setRepairForm({
                                ...repairForm,
                                workSummary: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div>
                          <button type="submit" className="btn-solid" disabled={busy}>
                            Append repair event
                          </button>
                        </div>
                      </form>
                    ) : (
                      <form className="rc-stack" onSubmit={handleInitiateTransfer}>
                        <div className="rc-alert rc-alert-info">
                          A recorded control transfer documents an attested
                          passport handover—it does not independently establish
                          legal title without offline proof of sale.
                        </div>
                        <div className="rc-grid-2">
                          <div className="rc-field">
                            <label>Recipient email</label>
                            <input
                              className="rc-input"
                              type="email"
                              required
                              value={transferForm.toEmail}
                              onChange={(e) =>
                                setTransferForm({
                                  ...transferForm,
                                  toEmail: e.target.value,
                                })
                              }
                              placeholder="buyer@recheck.ng"
                            />
                          </div>
                          <div className="rc-field">
                            <label>Transfer type</label>
                            <select
                              className="rc-select"
                              value={transferForm.transferType}
                              onChange={(e) =>
                                setTransferForm({
                                  ...transferForm,
                                  transferType: e.target.value,
                                })
                              }
                            >
                              <option value="SALE">Sale</option>
                              <option value="TRADE_IN">Trade-in</option>
                              <option value="CONSIGNMENT">Consignment</option>
                              <option value="GIFT">Gift</option>
                            </select>
                          </div>
                        </div>
                        <div className="rc-field">
                          <label>Sender handover attestation</label>
                          <textarea
                            className="rc-textarea"
                            required
                            value={transferForm.sellerAttestation}
                            onChange={(e) =>
                              setTransferForm({
                                ...transferForm,
                                sellerAttestation: e.target.value,
                              })
                            }
                          />
                        </div>
                        <div>
                          <button type="submit" className="btn-solid" disabled={busy}>
                            Initiate passport transfer
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                <div className="rc-card">
                  <div className="rc-table-wrap">
                    <table className="rc-table">
                      <thead>
                        <tr>
                          <th>Passport ID</th>
                          <th>Device</th>
                          <th>State &amp; Provenance</th>
                          <th>History</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {devices.length === 0 ? (
                          <tr>
                            <td colSpan={5} style={{ color: "var(--muted)" }}>
                              No devices in your workspace yet.
                            </td>
                          </tr>
                        ) : (
                          devices.map((d) => {
                            const incomingTransfer = d.transfers.find(
                              (t) =>
                                t.toEmail.toLowerCase() ===
                                user.email.toLowerCase()
                            );
                            const outgoingTransfer = d.transfers.find(
                              () => d.ownerUserId === user.id
                            );
                            return (
                              <tr key={d.id}>
                                <td>
                                  <Link
                                    href={`/passport/${d.recheckId}`}
                                    className="rc-mono"
                                    style={{
                                      color: "var(--purple)",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {d.recheckId}
                                  </Link>
                                  {d.identifiers.map((id) => (
                                    <div
                                      key={id.id}
                                      className="rc-mono"
                                      style={{ fontSize: 10, color: "var(--muted)" }}
                                    >
                                      {id.identifierType}: {id.lastFourHint}
                                    </div>
                                  ))}
                                </td>
                                <td>
                                  <strong>
                                    {d.make} {d.model}
                                  </strong>
                                  <div style={{ fontSize: 12, color: "var(--muted)" }}>
                                    {[
                                      d.storageGb ? `${d.storageGb} GB` : null,
                                      d.color,
                                      d.declaredCondition,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </div>
                                  {incomingTransfer && (
                                    <div style={{ marginTop: 8 }}>
                                      <button
                                        type="button"
                                        className="btn-lime btn-sm"
                                        disabled={busy}
                                        onClick={() =>
                                          void handleRespondTransfer(
                                            d.recheckId,
                                            incomingTransfer.id,
                                            "ACCEPT"
                                          )
                                        }
                                      >
                                        Accept incoming transfer ✓
                                      </button>
                                    </div>
                                  )}
                                  {outgoingTransfer && !incomingTransfer && (
                                    <div
                                      className="rc-row"
                                      style={{ marginTop: 6, fontSize: 11 }}
                                    >
                                      <span className="rc-badge rc-badge-partial">
                                        Pending → {outgoingTransfer.toEmail}
                                      </span>
                                      <button
                                        type="button"
                                        className="btn-ghost btn-sm"
                                        onClick={() =>
                                          void handleRespondTransfer(
                                            d.recheckId,
                                            outgoingTransfer.id,
                                            "CANCEL"
                                          )
                                        }
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <div className="rc-stack" style={{ gap: 6 }}>
                                    <span
                                      className={`rc-badge ${
                                        d.recordState === "VERIFIED"
                                          ? "rc-badge-verified"
                                          : d.recordState === "PARTIALLY_VERIFIED"
                                            ? "rc-badge-partial"
                                            : d.recordState === "DISPUTED"
                                              ? "rc-badge-warn"
                                              : d.recordState === "REVOKED"
                                                ? "rc-badge-danger"
                                                : "rc-badge-neutral"
                                      }`}
                                    >
                                      {d.recordState}
                                    </span>
                                    <span style={{ fontSize: 11, color: "var(--muted)" }}>
                                      {d.provenanceLabel.replace(/_/g, " ")}
                                    </span>
                                  </div>
                                </td>
                                <td className="rc-mono" style={{ fontSize: 11 }}>
                                  <div>{d._count.events} events</div>
                                  <div>{d._count.inspections} inspections</div>
                                  <div>{d._count.repairs} repairs</div>
                                  {d._count.disputes > 0 && (
                                    <div style={{ color: "#b52b27" }}>
                                      {d._count.disputes} open dispute(s)
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <div className="rc-row">
                                    <Link
                                      href={`/passport/${d.recheckId}`}
                                      className="btn-ghost btn-sm"
                                    >
                                      Passport ↗
                                    </Link>
                                    <a
                                      href={`/api/v1/devices/${d.recheckId}/qr`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="btn-ghost btn-sm"
                                    >
                                      QR
                                    </a>
                                    {(d.ownerUserId === user.id ||
                                      user.role === "TECHNICIAN" ||
                                      user.role === "ADMIN") && (
                                      <button
                                        type="button"
                                        className="btn-ghost btn-sm"
                                        onClick={() =>
                                          setActiveAction({
                                            recheckId: d.recheckId,
                                            mode: "repair",
                                          })
                                        }
                                      >
                                        + Repair
                                      </button>
                                    )}
                                    {(d.ownerUserId === user.id ||
                                      user.role === "ADMIN") && (
                                      <button
                                        type="button"
                                        className="btn-ghost btn-sm"
                                        onClick={() =>
                                          setActiveAction({
                                            recheckId: d.recheckId,
                                            mode: "transfer",
                                          })
                                        }
                                      >
                                        Transfer
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: REGISTER DEVICE */}
            {tab === "register" && canRegisterDevice && (
              <div className="rc-card" style={{ maxWidth: 760 }}>
                <div className="section-kicker" style={{ marginBottom: 8 }}>
                  NEW DEVICE PASSPORT
                </div>
                <h2 style={{ fontSize: 26, margin: "0 0 8px" }}>
                  Register a smartphone
                </h2>
                <p className="rc-sub" style={{ marginBottom: 20 }}>
                  Generates an opaque ReCheck ID, encrypts IMEI/serial at rest
                  (AES-256-GCM), checks keyed HMAC duplicates, and queues a
                  Soroban hash commitment.
                </p>

                <form className="rc-stack" onSubmit={handleRegisterDevice}>
                  <div className="rc-grid-2">
                    <div className="rc-field">
                      <label>Make / brand</label>
                      <input
                        className="rc-input"
                        required
                        value={devForm.make}
                        onChange={(e) =>
                          setDevForm({ ...devForm, make: e.target.value })
                        }
                        placeholder="Apple, Samsung, Google..."
                      />
                    </div>
                    <div className="rc-field">
                      <label>Model</label>
                      <input
                        className="rc-input"
                        required
                        value={devForm.model}
                        onChange={(e) =>
                          setDevForm({ ...devForm, model: e.target.value })
                        }
                        placeholder="iPhone 14 Pro"
                      />
                    </div>
                  </div>

                  <div className="rc-grid-3">
                    <div className="rc-field">
                      <label>Storage (GB)</label>
                      <input
                        className="rc-input"
                        type="number"
                        value={devForm.storageGb}
                        onChange={(e) =>
                          setDevForm({ ...devForm, storageGb: e.target.value })
                        }
                      />
                    </div>
                    <div className="rc-field">
                      <label>Color</label>
                      <input
                        className="rc-input"
                        value={devForm.color}
                        onChange={(e) =>
                          setDevForm({ ...devForm, color: e.target.value })
                        }
                        placeholder="Deep Purple"
                      />
                    </div>
                    <div className="rc-field">
                      <label>Release year</label>
                      <input
                        className="rc-input"
                        type="number"
                        value={devForm.releaseYear}
                        onChange={(e) =>
                          setDevForm({ ...devForm, releaseYear: e.target.value })
                        }
                      />
                    </div>
                  </div>

                  <div className="rc-grid-2">
                    <div className="rc-field">
                      <label>IMEI (private — encrypted &amp; HMAC-checked)</label>
                      <input
                        className="rc-input rc-mono"
                        value={devForm.imei}
                        onChange={(e) =>
                          setDevForm({ ...devForm, imei: e.target.value })
                        }
                        placeholder="356789112233445"
                      />
                      <small>Never published on the public passport or Stellar chain.</small>
                    </div>
                    <div className="rc-field">
                      <label>Serial number (optional, private)</label>
                      <input
                        className="rc-input rc-mono"
                        value={devForm.serialNumber}
                        onChange={(e) =>
                          setDevForm({ ...devForm, serialNumber: e.target.value })
                        }
                        placeholder="C02X..."
                      />
                    </div>
                  </div>

                  <div className="rc-field">
                    <label>Declared condition</label>
                    <input
                      className="rc-input"
                      required
                      value={devForm.declaredCondition}
                      onChange={(e) =>
                        setDevForm({
                          ...devForm,
                          declaredCondition: e.target.value,
                        })
                      }
                      placeholder="e.g. Nigerian Used · Clean screen, minor bezel wear"
                    />
                  </div>

                  <div className="rc-field">
                    <label>Seller declaration notes</label>
                    <textarea
                      className="rc-textarea"
                      value={devForm.declaredNotes}
                      onChange={(e) =>
                        setDevForm({
                          ...devForm,
                          declaredNotes: e.target.value,
                        })
                      }
                      placeholder="Disclose known history, accessories, or previous service..."
                    />
                  </div>

                  <div>
                    <button type="submit" className="btn-solid" disabled={busy}>
                      {busy ? "Registering…" : "Create opaque device passport ↗"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* TAB 3: TECHNICIAN INSPECTION */}
            {tab === "inspect" && canInspect && (
              <div className="rc-card rc-stack">
                <div className="rc-between">
                  <div>
                    <div className="section-kicker" style={{ marginBottom: 4 }}>
                      VERSIONED CHECKLIST v1.0 · ED25519 SIGNED
                    </div>
                    <h2 style={{ fontSize: 26, margin: 0 }}>
                      Submit independent inspection
                    </h2>
                  </div>
                  {activeIssuer ? (
                    <span className="rc-badge rc-badge-verified">
                      ✓ Issuer {activeIssuer.issuerCode} Active
                    </span>
                  ) : (
                    <span className="rc-badge rc-badge-warn">
                      Pending Admin Issuer Approval
                    </span>
                  )}
                </div>

                {!activeIssuer ? (
                  <div className="rc-alert rc-alert-info">
                    Your issuer identity is not yet active. Ask an administrator
                    to approve your issuer key before signing inspections.
                  </div>
                ) : (
                  <form className="rc-stack" onSubmit={handleSubmitInspection}>
                    <div className="rc-grid-2">
                      <div className="rc-field">
                        <label>Target device passport</label>
                        <select
                          className="rc-select rc-mono"
                          value={inspDeviceId}
                          onChange={(e) => setInspDeviceId(e.target.value)}
                          required
                        >
                          {devices.map((d) => (
                            <option key={d.id} value={d.recheckId}>
                              {d.recheckId} — {d.make} {d.model} ({d.recordState})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="rc-field">
                        <label>Attach private evidence photo/PDF (optional)</label>
                        <input
                          type="file"
                          className="rc-input"
                          accept="image/jpeg,image/png,image/webp,application/pdf"
                          onChange={handleUploadEvidence}
                        />
                        {uploadedEvidence.length > 0 && (
                          <small>
                            Attached:{" "}
                            {uploadedEvidence.map((e) => e.fileName).join(", ")}
                          </small>
                        )}
                      </div>
                    </div>

                    <div className="rc-stack" style={{ gap: 12 }}>
                      {inspItems.map((item, idx) => (
                        <div key={item.categoryKey} className="rc-card-muted">
                          <div className="rc-between" style={{ marginBottom: 8 }}>
                            <div>
                              <strong>{item.label}</strong>
                              <div style={{ fontSize: 12, color: "var(--muted)" }}>
                                {item.description}
                              </div>
                            </div>
                            <select
                              className="rc-select"
                              style={{ width: 170 }}
                              value={item.result}
                              onChange={(e) => {
                                const next = [...inspItems];
                                next[idx] = {
                                  ...next[idx],
                                  result: e.target.value as
                                    | "PASS"
                                    | "ISSUE_FOUND"
                                    | "NOT_TESTED"
                                    | "NOT_APPLICABLE",
                                };
                                setInspItems(next);
                              }}
                            >
                              <option value="PASS">PASS</option>
                              <option value="ISSUE_FOUND">ISSUE FOUND</option>
                              <option value="NOT_TESTED">NOT TESTED</option>
                              <option value="NOT_APPLICABLE">NOT APPLICABLE</option>
                            </select>
                          </div>
                          <input
                            className="rc-input"
                            placeholder="Category findings or test measurements..."
                            value={item.notes}
                            onChange={(e) => {
                              const next = [...inspItems];
                              next[idx] = { ...next[idx], notes: e.target.value };
                              setInspItems(next);
                            }}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="rc-field">
                      <label>Overall technician summary</label>
                      <textarea
                        className="rc-textarea"
                        required
                        minLength={5}
                        value={inspSummary}
                        onChange={(e) => setInspSummary(e.target.value)}
                        placeholder="Summarize hardware health, battery metrics, SIM lock testing, and any defects found..."
                      />
                    </div>

                    <div className="rc-field">
                      <label>Explicit scope &amp; limitations</label>
                      <textarea
                        className="rc-textarea"
                        required
                        minLength={5}
                        value={inspLimitations}
                        onChange={(e) => setInspLimitations(e.target.value)}
                      />
                    </div>

                    <div>
                      <button type="submit" className="btn-solid" disabled={busy}>
                        {busy
                          ? "Signing canonical digest…"
                          : "Sign with Ed25519 & anchor inspection ↗"}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* TAB 4: ADMIN GOVERNANCE & STELLAR OUTBOX */}
            {tab === "admin" && user.role === "ADMIN" && (
              <div className="rc-stack">
                {/* Stellar Outbox Card */}
                <section className="rc-card-dark rc-stack">
                  <div className="rc-between">
                    <div>
                      <div className="section-kicker light-kicker" style={{ marginBottom: 4 }}>
                        STELLAR / SOROBAN COMMITMENT OUTBOX
                      </div>
                      <h2 style={{ fontSize: 22, margin: 0 }}>
                        Network: {stellarMeta?.network || "testnet"} · Contract:{" "}
                        <span className="rc-mono">
                          {stellarMeta?.contractId
                            ? `${stellarMeta.contractId.slice(0, 14)}…`
                            : "Not set in .env"}
                        </span>
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="btn-lime"
                      disabled={busy}
                      onClick={() => void handleProcessOutbox()}
                    >
                      {busy ? "Submitting…" : "Process pending anchors ↗"}
                    </button>
                  </div>

                  <div className="rc-table-wrap">
                    <table className="rc-table">
                      <thead>
                        <tr>
                          <th>Device</th>
                          <th>Event</th>
                          <th>Digest</th>
                          <th>Status</th>
                          <th>Stellar Tx</th>
                        </tr>
                      </thead>
                      <tbody>
                        {anchors.slice(0, 12).map((a) => (
                          <tr key={a.id}>
                            <td className="rc-mono">{a.device.recheckId}</td>
                            <td>
                              #{a.deviceEvent.sequenceNumber}{" "}
                              {a.deviceEvent.eventType}
                            </td>
                            <td className="rc-mono">{a.eventDigest.slice(0, 14)}…</td>
                            <td>
                              <span
                                className={`rc-badge ${
                                  a.status === "CONFIRMED"
                                    ? "rc-badge-verified"
                                    : a.status === "FAILED"
                                      ? "rc-badge-danger"
                                      : "rc-badge-partial"
                                }`}
                              >
                                {a.status}
                              </span>
                            </td>
                            <td className="rc-mono">
                              {a.txHash ? (
                                <a
                                  href={`https://stellar.expert/explorer/testnet/tx/${a.txHash}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  style={{ color: "var(--lime)", textDecoration: "underline" }}
                                >
                                  {a.txHash.slice(0, 12)}… ↗
                                </a>
                              ) : (
                                a.lastError?.slice(0, 40) || "—"
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Issuer Registry */}
                <section className="rc-card rc-stack">
                  <div className="section-kicker" style={{ marginBottom: 0 }}>
                    APPROVED ISSUER REGISTRY ({issuers.length})
                  </div>
                  <form className="rc-grid-3" onSubmit={handleCreateIssuer}>
                    <input
                      className="rc-input"
                      type="email"
                      required
                      placeholder="User email (existing account)"
                      value={newIssuerEmail}
                      onChange={(e) => setNewIssuerEmail(e.target.value)}
                    />
                    <input
                      className="rc-input"
                      required
                      placeholder="Issuer display name"
                      value={newIssuerName}
                      onChange={(e) => setNewIssuerName(e.target.value)}
                    />
                    <div className="rc-row">
                      <select
                        className="rc-select"
                        style={{ flex: 1 }}
                        value={newIssuerType}
                        onChange={(e) =>
                          setNewIssuerType(
                            e.target.value as "TECHNICIAN" | "RETAILER"
                          )
                        }
                      >
                        <option value="TECHNICIAN">TECHNICIAN</option>
                        <option value="RETAILER">RETAILER</option>
                      </select>
                      <button type="submit" className="btn-solid btn-sm" disabled={busy}>
                        Approve + Key
                      </button>
                    </div>
                  </form>

                  <div className="rc-table-wrap">
                    <table className="rc-table">
                      <thead>
                        <tr>
                          <th>Issuer</th>
                          <th>Type / Key</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {issuers.map((iss) => (
                          <tr key={iss.id}>
                            <td>
                              <strong>{iss.displayName}</strong>
                              <div className="rc-mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                                {iss.issuerCode} · {iss.user.email}
                              </div>
                            </td>
                            <td className="rc-mono" style={{ fontSize: 11 }}>
                              <div>
                                {iss.issuerType} · v{iss.keyVersion}
                              </div>
                              <div>{iss.publicKeyHex.slice(0, 18)}…</div>
                            </td>
                            <td>
                              <span
                                className={`rc-badge ${
                                  iss.status === "ACTIVE"
                                    ? "rc-badge-verified"
                                    : iss.status === "PENDING"
                                      ? "rc-badge-partial"
                                      : "rc-badge-danger"
                                }`}
                              >
                                {iss.status}
                              </span>
                            </td>
                            <td>
                              <div className="rc-row">
                                {iss.status !== "ACTIVE" && (
                                  <button
                                    type="button"
                                    className="btn-ghost btn-sm"
                                    onClick={() =>
                                      void handleIssuerAction(iss.id, "APPROVE")
                                    }
                                  >
                                    Approve
                                  </button>
                                )}
                                {iss.status === "ACTIVE" && (
                                  <>
                                    <button
                                      type="button"
                                      className="btn-ghost btn-sm"
                                      onClick={() =>
                                        void handleIssuerAction(iss.id, "ROTATE_KEY")
                                      }
                                    >
                                      Rotate key
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-ghost btn-sm"
                                      onClick={() =>
                                        void handleIssuerAction(iss.id, "SUSPEND")
                                      }
                                    >
                                      Suspend
                                    </button>
                                  </>
                                )}
                                {iss.status !== "REVOKED" && (
                                  <button
                                    type="button"
                                    className="btn-danger"
                                    onClick={() =>
                                      void handleIssuerAction(iss.id, "REVOKE")
                                    }
                                  >
                                    Revoke
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Disputes */}
                <section className="rc-card rc-stack">
                  <div className="section-kicker" style={{ marginBottom: 0 }}>
                    DISPUTE REVIEW QUEUE ({disputes.length})
                  </div>
                  {disputes.length === 0 ? (
                    <p className="rc-sub">No disputes submitted.</p>
                  ) : (
                    disputes.map((d) => (
                      <div key={d.id} className="rc-card-muted rc-stack" style={{ gap: 8 }}>
                        <div className="rc-between">
                          <strong>
                            {d.device.recheckId} · {d.device.make} {d.device.model} —{" "}
                            {d.reasonCategory.replace(/_/g, " ")}
                          </strong>
                          <span className="rc-badge rc-badge-warn">{d.status}</span>
                        </div>
                        <p style={{ margin: 0, fontSize: 13 }}>{d.description}</p>
                        <small className="rc-mono">Reporter: {d.reporterEmail}</small>
                        {(d.status === "OPEN" || d.status === "UNDER_REVIEW") && (
                          <div className="rc-row">
                            <button
                              type="button"
                              className="btn-solid btn-sm"
                              onClick={() =>
                                void handleResolveDispute(
                                  d.device.recheckId,
                                  d.id,
                                  "RESOLVED",
                                  false
                                )
                              }
                            >
                              Resolve &amp; restore state
                            </button>
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              onClick={() =>
                                void handleResolveDispute(
                                  d.device.recheckId,
                                  d.id,
                                  "DISMISSED",
                                  false
                                )
                              }
                            >
                              Dismiss
                            </button>
                            <button
                              type="button"
                              className="btn-danger"
                              onClick={() =>
                                void handleResolveDispute(
                                  d.device.recheckId,
                                  d.id,
                                  "RESOLVED",
                                  true
                                )
                              }
                            >
                              Revoke device record
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </section>

                {/* Waitlist + Audit Log */}
                <div className="rc-grid-2">
                  <section className="rc-card rc-stack">
                    <div className="section-kicker" style={{ marginBottom: 0 }}>
                      PILOT WAITLIST ({waitlist.length})
                    </div>
                    {waitlist.length === 0 ? (
                      <p className="rc-sub">No waitlist signups yet.</p>
                    ) : (
                      waitlist.slice(0, 15).map((w) => (
                        <div key={w.id} className="rc-between" style={{ fontSize: 13 }}>
                          <span>{w.email}</span>
                          <span className="rc-badge rc-badge-neutral">
                            {w.role} {w.city ? `· ${w.city}` : ""}
                          </span>
                        </div>
                      ))
                    )}
                  </section>

                  <section className="rc-card rc-stack">
                    <div className="section-kicker" style={{ marginBottom: 0 }}>
                      IMMUTABLE AUDIT LOG ({auditLogs.length})
                    </div>
                    {auditLogs.slice(0, 12).map((log) => (
                      <div key={log.id} style={{ fontSize: 12, borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
                        <div className="rc-between">
                          <strong className="rc-mono">{log.action}</strong>
                          <span className="rc-mono" style={{ color: "var(--muted)" }}>
                            {log.outcome}
                          </span>
                        </div>
                        <div style={{ color: "var(--muted)" }}>
                          {log.targetType}:{log.targetId} ·{" "}
                          {log.actor?.email || "anonymous"}
                        </div>
                      </div>
                    ))}
                  </section>
                </div>
              </div>
            )}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
