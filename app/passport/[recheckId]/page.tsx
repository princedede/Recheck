"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

interface PassportResponse {
  passport: {
    recheckId: string;
    make: string;
    model: string;
    variant: string | null;
    storageGb: number | null;
    color: string | null;
    releaseYear: number | null;
    declaredCondition: string;
    declaredNotes: string | null;
    provenanceLabel: string;
    provenanceMeta: { label: string; description: string } | null;
    recordState: string;
    recordStateMeta: {
      label: string;
      tone: "verified" | "partial" | "neutral" | "warn" | "danger";
      summary: string;
    } | null;
    retailerOrganization: {
      name: string;
      city: string;
      state: string;
    } | null;
    privateIdentifiersRecorded: string[];
    createdAt: string;
    updatedAt: string;
  };
  integrity: {
    allDigestsValid: boolean;
    allChainLinksValid: boolean;
    allSignaturesValid: boolean;
    anyRevokedIssuer: boolean;
    totalEvents: number;
    anchoredEvents: number;
    liveChainCheck: {
      checked: boolean;
      verified: boolean;
      network: string;
      contractId: string | null;
      sequence?: number;
      anchoredAt?: number;
      error?: string;
    } | null;
  };
  inspections: Array<{
    id: string;
    checklistVersion: string;
    overallOutcome: string;
    summaryNotes: string;
    limitations: string;
    reportDigest: string;
    signatureHex: string;
    signatureVerified: boolean;
    inspectedAt: string;
    revokedAt: string | null;
    revocationReason: string | null;
    issuer: {
      issuerCode: string;
      displayName: string;
      issuerType: string;
      status: string;
      publicKeyPrefix: string;
    };
    items: Array<{
      id: string;
      categoryKey: string;
      label: string;
      description: string;
      result: "PASS" | "ISSUE_FOUND" | "NOT_TESTED" | "NOT_APPLICABLE";
      notes: string | null;
    }>;
    evidence: Array<{
      id: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      sha256Digest: string;
      caption: string | null;
      signedUrl: string;
    }>;
  }>;
  repairs: Array<{
    id: string;
    serviceProviderName: string;
    workSummary: string;
    partsReplaced: string | null;
    warrantyDays: number | null;
    repairedAt: string;
    issuer: { issuerCode: string; displayName: string; status: string } | null;
  }>;
  transfers: Array<{
    id: string;
    transferType: string;
    status: string;
    sellerAttestation: string;
    buyerAttestation: string | null;
    completedAt: string | null;
    createdAt: string;
  }>;
  disputes: Array<{
    id: string;
    reasonCategory: string;
    description: string;
    status: string;
    resolutionNotes: string | null;
    resolvedAt: string | null;
    createdAt: string;
  }>;
  timeline: Array<{
    id: string;
    sequenceNumber: number;
    eventType: string;
    provenanceLabel: string;
    provenanceMeta: { label: string } | null;
    payloadDigest: string;
    digestMatches: boolean;
    chainLinkValid: boolean;
    signatureValid: boolean | null;
    issuer: {
      issuerCode: string;
      displayName: string;
      status: string;
    } | null;
    chainAnchor: {
      network: string;
      contractId: string | null;
      txHash: string | null;
      ledgerSequence: number | null;
      status: string;
      anchoredAt: string | null;
    } | null;
    createdAt: string;
  }>;
  disclosures: {
    privacyNote: string;
    trustBoundary: string;
  };
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function itemBadge(result: string) {
  if (result === "PASS") return "rc-badge rc-badge-verified";
  if (result === "ISSUE_FOUND") return "rc-badge rc-badge-danger";
  if (result === "NOT_TESTED") return "rc-badge rc-badge-partial";
  return "rc-badge rc-badge-neutral";
}

export default function DevicePassportPage() {
  const params = useParams<{ recheckId: string }>();
  const recheckId = decodeURIComponent(params.recheckId || "");

  const [data, setData] = useState<PassportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [verifyingChain, setVerifyingChain] = useState(false);

  // Dispute form state
  const [showDispute, setShowDispute] = useState(false);
  const [disputeEmail, setDisputeEmail] = useState("");
  const [disputeReason, setDisputeReason] = useState("CONDITION_MISMATCH");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [disputeMsg, setDisputeMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const loadPassport = useCallback(
    async (verifyChain = false) => {
      if (verifyChain) setVerifyingChain(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await fetch(
          `/api/v1/devices/${encodeURIComponent(recheckId)}/passport${
            verifyChain ? "?verifyChain=1" : ""
          }`
        );
        const body = await res.json();
        if (!res.ok) {
          setError(body.error || "Could not load passport.");
          setData(null);
        } else {
          setData(body);
        }
      } catch {
        setError("Failed to connect to ReCheck API.");
      } finally {
        setLoading(false);
        setVerifyingChain(false);
      }
    },
    [recheckId]
  );

  useEffect(() => {
    if (recheckId) {
      void loadPassport(false);
    }
  }, [recheckId, loadPassport]);

  async function submitDispute(e: React.FormEvent) {
    e.preventDefault();
    setDisputeMsg(null);
    setSubmittingDispute(true);
    try {
      const res = await fetch(
        `/api/v1/devices/${encodeURIComponent(recheckId)}/disputes`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reporterEmail: disputeEmail || undefined,
            reasonCategory: disputeReason,
            description: disputeDesc,
          }),
        }
      );
      const body = await res.json();
      if (!res.ok) {
        setDisputeMsg({
          type: "error",
          text: body.error || "Could not submit dispute.",
        });
      } else {
        setDisputeMsg({
          type: "success",
          text: "Concern recorded and appended to this device's passport timeline.",
        });
        setDisputeDesc("");
        setShowDispute(false);
        await loadPassport(false);
      }
    } catch {
      setDisputeMsg({ type: "error", text: "Network error submitting dispute." });
    } finally {
      setSubmittingDispute(false);
    }
  }

  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="app-main wrap">
        <div className="rc-between" style={{ marginBottom: 16 }}>
          <Link href="/passport" className="rc-mono" style={{ color: "var(--purple)" }}>
            ← Back to passport lookup
          </Link>
          <div className="rc-row">
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => window.print()}
            >
              Print passport
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() => setShowDispute((v) => !v)}
            >
              {showDispute ? "Close concern form" : "Raise a concern"}
            </button>
          </div>
        </div>

        {loading && (
          <div className="rc-card">
            <p className="rc-mono">Loading &amp; verifying cryptographic passport…</p>
          </div>
        )}

        {error && !loading && (
          <div className="rc-card rc-stack">
            <div className="rc-alert rc-alert-error">{error}</div>
            <div>
              <Link href="/passport" className="btn-solid">
                Try another ReCheck ID
              </Link>
            </div>
          </div>
        )}

        {data && !loading && (
          <div className="rc-stack">
            {/* Dispute form drawer */}
            {showDispute && (
              <div className="rc-card">
                <h3 style={{ marginBottom: 8 }}>Raise a buyer or stakeholder concern</h3>
                <p className="rc-sub" style={{ marginBottom: 16 }}>
                  Flagging a concern appends a visible dispute record to this
                  passport so prospective buyers are warned while an administrator
                  reviews the evidence.
                </p>
                <form className="rc-stack" onSubmit={submitDispute}>
                  <div className="rc-grid-2">
                    <div className="rc-field">
                      <label htmlFor="disp-email">Your email (for reviewer follow-up)</label>
                      <input
                        id="disp-email"
                        className="rc-input"
                        type="email"
                        placeholder="buyer@example.com (optional if signed in)"
                        value={disputeEmail}
                        onChange={(e) => setDisputeEmail(e.target.value)}
                      />
                    </div>
                    <div className="rc-field">
                      <label htmlFor="disp-reason">Concern category</label>
                      <select
                        id="disp-reason"
                        className="rc-select"
                        value={disputeReason}
                        onChange={(e) => setDisputeReason(e.target.value)}
                      >
                        <option value="CONDITION_MISMATCH">Physical condition mismatch</option>
                        <option value="UNDISCLOSED_REPAIR">Undisclosed repair or replaced part</option>
                        <option value="IDENTIFIER_CONCERN">IMEI / serial inconsistency</option>
                        <option value="ISSUER_MISCONDUCT">Technician / issuer misconduct</option>
                        <option value="OTHER">Other concern</option>
                      </select>
                    </div>
                  </div>
                  <div className="rc-field">
                    <label htmlFor="disp-desc">Details of what does not match</label>
                    <textarea
                      id="disp-desc"
                      className="rc-textarea"
                      required
                      minLength={10}
                      placeholder="Describe the discrepancy observed on the physical device vs. the recorded passport..."
                      value={disputeDesc}
                      onChange={(e) => setDisputeDesc(e.target.value)}
                    />
                  </div>
                  {disputeMsg && (
                    <div
                      className={`rc-alert ${
                        disputeMsg.type === "success"
                          ? "rc-alert-success"
                          : "rc-alert-error"
                      }`}
                    >
                      {disputeMsg.text}
                    </div>
                  )}
                  <div>
                    <button
                      type="submit"
                      className="btn-solid"
                      disabled={submittingDispute}
                    >
                      {submittingDispute ? "Recording concern…" : "Submit dispute record"}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Header summary + QR card */}
            <div className="rc-passport-layout">
              <div className="rc-card rc-stack">
                <div className="rc-between">
                  <div className="rc-row">
                    <span
                      className={`rc-badge rc-badge-${
                        data.passport.recordStateMeta?.tone || "neutral"
                      }`}
                    >
                      ● {data.passport.recordStateMeta?.label || data.passport.recordState}
                    </span>
                    <span className="rc-badge rc-badge-neutral">
                      {data.passport.provenanceMeta?.label || data.passport.provenanceLabel}
                    </span>
                  </div>
                  <span className="rc-mono" style={{ color: "var(--purple)", fontWeight: 600 }}>
                    {data.passport.recheckId}
                  </span>
                </div>

                <div>
                  <h1 style={{ fontSize: "clamp(28px, 3vw, 40px)", margin: "0 0 6px" }}>
                    {data.passport.make} {data.passport.model}
                  </h1>
                  <p className="rc-sub">
                    {[
                      data.passport.variant,
                      data.passport.storageGb ? `${data.passport.storageGb} GB` : null,
                      data.passport.color,
                      data.passport.releaseYear ? String(data.passport.releaseYear) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>

                {data.passport.recordStateMeta && (
                  <div className="rc-alert rc-alert-info">
                    <strong>Record state ({data.passport.recordState.toLowerCase()}):</strong>{" "}
                    {data.passport.recordStateMeta.summary}
                  </div>
                )}

                <div className="rc-grid-2">
                  <div className="rc-card-muted">
                    <div className="section-kicker" style={{ marginBottom: 6 }}>
                      SELLER / RETAILER DECLARATION
                    </div>
                    <strong style={{ display: "block", marginBottom: 4 }}>
                      {data.passport.declaredCondition}
                    </strong>
                    <p className="rc-sub" style={{ fontSize: 12 }}>
                      {data.passport.declaredNotes || "No additional seller notes provided."}
                    </p>
                    {data.passport.retailerOrganization && (
                      <p className="rc-mono" style={{ marginTop: 8, marginBottom: 0 }}>
                        Org: {data.passport.retailerOrganization.name} (
                        {data.passport.retailerOrganization.city},{" "}
                        {data.passport.retailerOrganization.state})
                      </p>
                    )}
                  </div>

                  <div className="rc-card-muted">
                    <div className="section-kicker" style={{ marginBottom: 6 }}>
                      PRIVATE IDENTIFIER PROTECTION
                    </div>
                    <strong style={{ display: "block", marginBottom: 4 }}>
                      {data.passport.privateIdentifiersRecorded.length > 0
                        ? `${data.passport.privateIdentifiersRecorded.join(" & ")} protected off-chain`
                        : "No hardware identifier attached yet"}
                    </strong>
                    <p className="rc-sub" style={{ fontSize: 12 }}>
                      Raw IMEIs and serial numbers are encrypted at rest with
                      AES-256-GCM and deduplicated via keyed HMAC—never exposed
                      publicly or written to Stellar.
                    </p>
                  </div>
                </div>
              </div>

              {/* Right rail: QR + Integrity box */}
              <div className="rc-stack">
                <div className="rc-card" style={{ textAlign: "center" }}>
                  <div className="section-kicker" style={{ marginBottom: 10 }}>
                    PASSPORT QR CODE
                  </div>
                  <div className="qr-frame">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/v1/devices/${encodeURIComponent(
                        data.passport.recheckId
                      )}/qr`}
                      alt={`QR code for ${data.passport.recheckId}`}
                    />
                    <span className="rc-mono">{data.passport.recheckId}</span>
                  </div>
                  <p className="rc-sub" style={{ fontSize: 11, marginTop: 10 }}>
                    Resolves to opaque ReCheck ID only. Safe to print on device
                    tags or receipts.
                  </p>
                </div>

                <div className="rc-card-dark rc-stack" style={{ gap: 12 }}>
                  <div className="section-kicker light-kicker" style={{ marginBottom: 0 }}>
                    CRYPTOGRAPHIC INTEGRITY
                  </div>
                  <div className="rc-between">
                    <span style={{ fontSize: 12 }}>Canonical SHA-256 digests</span>
                    <span className="rc-badge rc-badge-verified">
                      {data.integrity.allDigestsValid ? "✓ ALL MATCH" : "✗ MISMATCH"}
                    </span>
                  </div>
                  <div className="rc-between">
                    <span style={{ fontSize: 12 }}>Append-only hash chain</span>
                    <span className="rc-badge rc-badge-verified">
                      {data.integrity.allChainLinksValid ? "✓ INTACT" : "✗ BROKEN"}
                    </span>
                  </div>
                  <div className="rc-between">
                    <span style={{ fontSize: 12 }}>Ed25519 issuer signatures</span>
                    <span
                      className={`rc-badge ${
                        data.integrity.allSignaturesValid &&
                        !data.integrity.anyRevokedIssuer
                          ? "rc-badge-verified"
                          : "rc-badge-warn"
                      }`}
                    >
                      {data.integrity.anyRevokedIssuer
                        ? "⚠ ISSUER REVOKED"
                        : data.integrity.allSignaturesValid
                          ? "✓ VALID"
                          : "✗ INVALID"}
                    </span>
                  </div>
                  <div className="rc-between">
                    <span style={{ fontSize: 12 }}>Stellar / Soroban anchors</span>
                    <span className="rc-mono" style={{ color: "var(--lime)" }}>
                      {data.integrity.anchoredEvents} / {data.integrity.totalEvents} confirmed
                    </span>
                  </div>

                  <button
                    type="button"
                    className="btn-lime btn-sm"
                    disabled={verifyingChain}
                    onClick={() => void loadPassport(true)}
                  >
                    {verifyingChain
                      ? "Querying Soroban RPC…"
                      : "Verify commitment on Stellar Testnet ↗"}
                  </button>

                  {data.integrity.liveChainCheck && (
                    <div
                      style={{
                        fontSize: 11,
                        padding: 10,
                        borderRadius: 4,
                        background: "#2d2433",
                        color: "#e6dfe8",
                      }}
                    >
                      {data.integrity.liveChainCheck.verified ? (
                        <>
                          <strong style={{ color: "var(--lime)" }}>
                            ✓ Confirmed directly on Soroban ({data.integrity.liveChainCheck.network})
                          </strong>
                          <div className="rc-mono" style={{ marginTop: 4 }}>
                            Seq #{data.integrity.liveChainCheck.sequence} · Contract{" "}
                            {data.integrity.liveChainCheck.contractId?.slice(0, 12)}…
                          </div>
                        </>
                      ) : (
                        <span>
                          Live chain check:{" "}
                          {data.integrity.liveChainCheck.error ||
                            "Latest event not yet confirmed on-chain (pending outbox)."}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Active / historical disputes */}
            {data.disputes.length > 0 && (
              <section className="rc-card rc-stack">
                <div className="section-kicker" style={{ marginBottom: 0 }}>
                  DISPUTES &amp; BUYER CONCERNS ({data.disputes.length})
                </div>
                {data.disputes.map((d) => (
                  <div key={d.id} className="rc-alert rc-alert-error">
                    <div className="rc-between" style={{ marginBottom: 6 }}>
                      <strong>{d.reasonCategory.replace(/_/g, " ")}</strong>
                      <span className="rc-badge rc-badge-danger">{d.status}</span>
                    </div>
                    <p style={{ margin: "0 0 6px" }}>{d.description}</p>
                    <small className="rc-mono">Opened {fmtDate(d.createdAt)}</small>
                    {d.resolutionNotes && (
                      <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid #ecb8bd" }}>
                        <strong>Admin review outcome:</strong> {d.resolutionNotes}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}

            {/* Independent Inspections */}
            <section className="rc-card rc-stack">
              <div className="rc-between">
                <div>
                  <div className="section-kicker" style={{ marginBottom: 4 }}>
                    INDEPENDENT INSPECTIONS ({data.inspections.length})
                  </div>
                  <h2 style={{ fontSize: 24, margin: 0 }}>Structured check breakdown</h2>
                </div>
              </div>

              {data.inspections.length === 0 ? (
                <div className="rc-card-muted">
                  No independent technician inspection has been recorded for this
                  device yet. Treat all details above as seller-declared only.
                </div>
              ) : (
                data.inspections.map((insp) => (
                  <div key={insp.id} className="rc-card-muted rc-stack">
                    <div className="rc-between">
                      <div>
                        <div className="rc-row">
                          <span className="rc-badge rc-badge-neutral">
                            {insp.issuer.issuerType === "TECHNICIAN"
                              ? "Independent inspection"
                              : "Retailer certified"}
                          </span>
                          <span
                            className={`rc-badge ${
                              insp.overallOutcome === "VERIFIED"
                                ? "rc-badge-verified"
                                : insp.overallOutcome === "PARTIALLY_VERIFIED"
                                  ? "rc-badge-partial"
                                  : "rc-badge-danger"
                            }`}
                          >
                            {insp.overallOutcome.replace(/_/g, " ")}
                          </span>
                          <span className="rc-badge rc-badge-verified">
                            {insp.signatureVerified ? "✓ Ed25519 Signed" : "✗ Sig Invalid"}
                          </span>
                        </div>
                        <h3 style={{ margin: "10px 0 4px", fontSize: 17 }}>
                          {insp.issuer.displayName} ({insp.issuer.issuerCode})
                        </h3>
                        <small className="rc-mono" style={{ color: "var(--muted)" }}>
                          Checklist {insp.checklistVersion} · Inspected {fmtDate(insp.inspectedAt)} · Key {insp.issuer.publicKeyPrefix}
                        </small>
                      </div>
                    </div>

                    <p style={{ margin: 0, fontSize: 14, lineHeight: 1.65 }}>
                      {insp.summaryNotes}
                    </p>

                    <div className="rc-alert rc-alert-info">
                      <strong>Inspection scope &amp; limitations:</strong>{" "}
                      {insp.limitations}
                    </div>

                    <div className="rc-table-wrap">
                      <table className="rc-table">
                        <thead>
                          <tr>
                            <th>Category</th>
                            <th>Result</th>
                            <th>Technician notes</th>
                          </tr>
                        </thead>
                        <tbody>
                          {insp.items.map((item) => (
                            <tr key={item.id}>
                              <td>
                                <strong>{item.label}</strong>
                                <div style={{ fontSize: 11, color: "var(--muted)" }}>
                                  {item.description}
                                </div>
                              </td>
                              <td>
                                <span className={itemBadge(item.result)}>
                                  {item.result.replace(/_/g, " ")}
                                </span>
                              </td>
                              <td style={{ fontSize: 12 }}>
                                {item.notes || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {insp.evidence.length > 0 && (
                      <div>
                        <div className="section-kicker" style={{ marginBottom: 8 }}>
                          ATTACHED EVIDENCE ({insp.evidence.length})
                        </div>
                        <div className="rc-row">
                          {insp.evidence.map((ev) => (
                            <a
                              key={ev.id}
                              href={ev.signedUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-ghost btn-sm"
                            >
                              {ev.caption || ev.fileName} (SHA-256: {ev.sha256Digest.slice(0, 8)}…) ↗
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="rc-code-box">
                      Report Digest (SHA-256): {insp.reportDigest}
                    </div>
                  </div>
                ))
              )}
            </section>

            {/* Repairs & Transfers */}
            <div className="rc-grid-2">
              <section className="rc-card rc-stack">
                <div className="section-kicker" style={{ marginBottom: 0 }}>
                  REPAIR &amp; SERVICE HISTORY ({data.repairs.length})
                </div>
                {data.repairs.length === 0 ? (
                  <p className="rc-sub">No repair or service records appended.</p>
                ) : (
                  data.repairs.map((r) => (
                    <div key={r.id} className="rc-card-muted">
                      <div className="rc-between">
                        <strong>{r.serviceProviderName}</strong>
                        <span className="rc-mono" style={{ fontSize: 11 }}>
                          {fmtDate(r.repairedAt)}
                        </span>
                      </div>
                      <p style={{ margin: "6px 0", fontSize: 13 }}>{r.workSummary}</p>
                      {r.partsReplaced && (
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                          Parts: {r.partsReplaced}
                          {r.warrantyDays ? ` · ${r.warrantyDays}-day warranty` : ""}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </section>

              <section className="rc-card rc-stack">
                <div className="section-kicker" style={{ marginBottom: 0 }}>
                  CONTROL TRANSFER HISTORY ({data.transfers.length})
                </div>
                <p className="rc-sub" style={{ fontSize: 12 }}>
                  Transfer records show attested passport handovers—not definitive
                  legal ownership title without supporting receipts and lawful proof.
                </p>
                {data.transfers.length === 0 ? (
                  <p className="rc-sub">No control transfers recorded yet.</p>
                ) : (
                  data.transfers.map((t) => (
                    <div key={t.id} className="rc-card-muted">
                      <div className="rc-between">
                        <strong>{t.transferType}</strong>
                        <span className="rc-badge rc-badge-neutral">{t.status}</span>
                      </div>
                      <p style={{ margin: "6px 0", fontSize: 12 }}>
                        Sender: {t.sellerAttestation}
                      </p>
                      {t.buyerAttestation && (
                        <p style={{ margin: "4px 0", fontSize: 12 }}>
                          Recipient: {t.buyerAttestation}
                        </p>
                      )}
                      <small className="rc-mono" style={{ color: "var(--muted)" }}>
                        {t.completedAt
                          ? `Completed ${fmtDate(t.completedAt)}`
                          : `Initiated ${fmtDate(t.createdAt)}`}
                      </small>
                    </div>
                  ))
                )}
              </section>
            </div>

            {/* Append-only event timeline */}
            <section className="rc-card rc-stack">
              <div className="section-kicker" style={{ marginBottom: 0 }}>
                APPEND-ONLY PROVENANCE TIMELINE ({data.timeline.length} EVENTS)
              </div>
              <div className="timeline-card">
                {data.timeline.map((ev) => (
                  <div key={ev.id} className="timeline-node">
                    <div className="rc-between">
                      <div className="rc-row">
                        <span className="rc-mono" style={{ color: "var(--purple)" }}>
                          #{ev.sequenceNumber}
                        </span>
                        <strong>{ev.eventType.replace(/_/g, " ")}</strong>
                        <span className="rc-badge rc-badge-neutral">
                          {ev.provenanceMeta?.label || ev.provenanceLabel}
                        </span>
                      </div>
                      <span className="rc-mono" style={{ fontSize: 11, color: "var(--muted)" }}>
                        {fmtDate(ev.createdAt)}
                      </span>
                    </div>
                    <div className="rc-row" style={{ marginTop: 8, fontSize: 11 }}>
                      <span className="rc-mono">
                        Digest: {ev.payloadDigest.slice(0, 20)}…{" "}
                        {ev.digestMatches ? "✓" : "✗"}
                      </span>
                      {ev.issuer && (
                        <span className="rc-mono">
                          Issuer: {ev.issuer.issuerCode} ({ev.issuer.status})
                        </span>
                      )}
                      {ev.chainAnchor && (
                        <span className="rc-mono">
                          Stellar:{" "}
                          {ev.chainAnchor.txHash ? (
                            <a
                              href={`https://stellar.expert/explorer/testnet/tx/${ev.chainAnchor.txHash}`}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "var(--purple)", textDecoration: "underline" }}
                            >
                              {ev.chainAnchor.txHash.slice(0, 12)}… (Confirmed) ↗
                            </a>
                          ) : (
                            ev.chainAnchor.status
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Explicit Trust Boundary Disclosure */}
            <section className="rc-card-muted">
              <div className="section-kicker" style={{ marginBottom: 8 }}>
                WHAT THIS PASSPORT PROVES — AND WHAT IT DOES NOT
              </div>
              <p className="rc-sub" style={{ maxWidth: "100%", fontSize: 13 }}>
                {data.disclosures.trustBoundary} {data.disclosures.privacyNote}
              </p>
            </section>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
