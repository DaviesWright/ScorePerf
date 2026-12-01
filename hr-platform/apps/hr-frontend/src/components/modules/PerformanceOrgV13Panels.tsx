"use client";

import React, { useCallback, useEffect, useState } from "react";
import { colors, radii, shadows, typography } from "../../design-system/tokens";

const cardStyle: React.CSSProperties = {
  backgroundColor: colors.surface,
  borderRadius: radii.lg,
  border: `1px solid ${colors.border}`,
  padding: "1.25rem",
  boxShadow: shadows.xs,
};

const inputStyle: React.CSSProperties = {
  padding: "0.45rem 0.65rem",
  borderRadius: radii.md,
  border: `1px solid ${colors.border}`,
  fontSize: typography.sizes.xs,
  backgroundColor: colors.surface,
  color: colors.textPrimary,
};

const btnPrimary: React.CSSProperties = {
  padding: "0.45rem 0.85rem",
  borderRadius: radii.md,
  border: "none",
  backgroundColor: colors.indigoPrimary,
  color: "#fff",
  fontSize: typography.sizes.xs,
  fontWeight: 600,
  cursor: "pointer",
};

const btnSecondary: React.CSSProperties = {
  padding: "0.4rem 0.75rem",
  borderRadius: radii.md,
  border: `1px solid ${colors.border}`,
  backgroundColor: colors.surface,
  color: colors.textPrimary,
  fontSize: typography.sizes.xs,
  fontWeight: 600,
  cursor: "pointer",
};

export function ContextualOrganogramDrawer({
  open,
  focusEmployeeId,
  onClose,
  onOpenAdminOrg,
}: {
  open: boolean;
  focusEmployeeId?: string;
  onClose: () => void;
  onOpenAdminOrg?: () => void;
}) {
  const [asOf, setAsOf] = useState(new Date().toISOString().slice(0, 10));
  const [overlay, setOverlay] = useState<"objectives" | "alignment">("objectives");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const loadContextual = useCallback(async () => {
    if (!open) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ asOf, depth: "2", overlay });
      if (focusEmployeeId) qs.set("focusId", focusEmployeeId);
      const res = await fetch(`/api/hr/performance/org/contextual?${qs.toString()}`);
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, [open, focusEmployeeId, asOf, overlay]);

  useEffect(() => {
    void loadContextual();
  }, [loadContextual]);

  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 80,
        display: "flex",
        justifyContent: "flex-end",
        backgroundColor: "rgba(15, 23, 42, 0.45)",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "540px",
          height: "100%",
          backgroundColor: colors.surface,
          display: "flex",
          flexDirection: "column",
          boxShadow: shadows.lg,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "1rem 1.25rem",
            borderBottom: `1px solid ${colors.border}`,
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: typography.sizes.base, fontWeight: 700, color: colors.indigoPrimary }}>
              Organogram
            </h3>
            <p style={{ margin: "0.2rem 0 0", fontSize: typography.sizes.xs, color: colors.textMuted }}>
              Reporting chain &amp; objective coverage
            </p>
          </div>
          <button type="button" onClick={onClose} style={btnSecondary}>
            Close
          </button>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "0.75rem",
            padding: "0.75rem 1.25rem",
            backgroundColor: colors.surfaceSubtle,
            borderBottom: `1px solid ${colors.borderSubtle}`,
          }}
        >
          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: typography.sizes.xs, fontWeight: 600 }}>
            As at:
            <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} style={inputStyle} />
          </label>
          <div style={{ display: "flex", gap: "0.35rem" }}>
            <button
              type="button"
              onClick={() => setOverlay("objectives")}
              style={overlay === "objectives" ? btnPrimary : btnSecondary}
            >
              Objectives
            </button>
            <button
              type="button"
              onClick={() => setOverlay("alignment")}
              style={overlay === "alignment" ? btnPrimary : btnSecondary}
            >
              Alignment
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "1.25rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          {loading ? (
            <div style={{ textAlign: "center", padding: "2rem", fontSize: typography.sizes.xs, color: colors.textMuted }}>
              Loading organogram...
            </div>
          ) : !data ? (
            <div style={{ textAlign: "center", padding: "2rem", fontSize: typography.sizes.xs, color: colors.textMuted }}>
              No organogram data available.
            </div>
          ) : (
            <>
              <div
                style={{
                  padding: "0.9rem 1rem",
                  borderRadius: radii.md,
                  border: `1px solid ${colors.indigoAction}`,
                  backgroundColor: colors.surfaceSubtle,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div style={{ fontSize: "11px", fontWeight: 700, color: colors.indigoAction, textTransform: "uppercase" }}>Focus</div>
                  <div style={{ fontSize: typography.sizes.sm, fontWeight: 700, color: colors.textPrimary }}>{data.focus?.name}</div>
                  <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>{data.focus?.role}</div>
                </div>
                <span
                  style={{
                    padding: "0.25rem 0.65rem",
                    borderRadius: radii.full,
                    fontSize: "12px",
                    fontWeight: 700,
                    backgroundColor: data.focus?.objectivePolicyValid ? "#dcfce7" : "#fef3c7",
                    color: data.focus?.objectivePolicyValid ? "#166534" : "#92400e",
                  }}
                >
                  {data.focus?.objectiveCount ?? 0} / 8–10 objectives
                </span>
              </div>

              <div>
                <h4 style={{ margin: "0 0 0.5rem", fontSize: "12px", fontWeight: 700, color: colors.textSecondary, textTransform: "uppercase" }}>
                  Reporting Chain
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                  {(data.reportingChain ?? []).map((node: any, idx: number) => (
                    <div
                      key={node.employeeId}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "0.55rem 0.75rem",
                        borderRadius: radii.md,
                        border: `1px solid ${colors.borderSubtle}`,
                        fontSize: typography.sizes.xs,
                      }}
                    >
                      <div>
                        <span style={{ marginRight: "0.4rem", color: colors.textMuted }}>{idx === 0 ? "●" : "↑"}</span>
                        <strong>{node.name}</strong>{" "}
                        <span style={{ color: colors.textMuted }}>· {node.role}</span>
                      </div>
                      <span style={{ fontSize: "11px", color: colors.textSecondary }}>{node.relationship}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 style={{ margin: "0 0 0.5rem", fontSize: "12px", fontWeight: 700, color: colors.textSecondary, textTransform: "uppercase" }}>
                  Direct &amp; Downstream Reports ({(data.descendants ?? []).length})
                </h4>
                {(data.descendants ?? []).length === 0 ? (
                  <div style={{ padding: "0.75rem", borderRadius: radii.md, border: `1px dashed ${colors.border}`, fontSize: typography.sizes.xs, color: colors.textMuted }}>
                    No downstream reports as at {asOf}.
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                    {data.descendants.map((d: any) => (
                      <div
                        key={`${d.employeeId}-${d.relationship}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "0.55rem 0.75rem",
                          marginLeft: `${Math.max(0, (d.level - 1) * 14)}px`,
                          borderRadius: radii.md,
                          border: `1px solid ${colors.borderSubtle}`,
                          fontSize: typography.sizes.xs,
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 600 }}>{d.name}</div>
                          <div style={{ fontSize: "11px", color: colors.textMuted }}>
                            {d.role} · {d.relationship}
                          </div>
                        </div>
                        <span
                          style={{
                            padding: "0.2rem 0.55rem",
                            borderRadius: radii.full,
                            fontSize: "11px",
                            fontWeight: 600,
                            backgroundColor: d.objectivePolicyValid ? "#dcfce7" : "#fef3c7",
                            color: d.objectivePolicyValid ? "#166534" : "#92400e",
                          }}
                        >
                          {d.objectiveCount} / 8–10
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0.75rem 1.25rem",
            borderTop: `1px solid ${colors.border}`,
            backgroundColor: colors.surfaceSubtle,
          }}
        >
          <span style={{ fontSize: "12px", color: colors.textMuted }}>As at {asOf}</span>
          {onOpenAdminOrg && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAdminOrg();
              }}
              style={btnPrimary}
            >
              Open Organisation Settings
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function ExecutiveOrgOverlayCard({ onOpenDrawer }: { onOpenDrawer: () => void }) {
  const [data, setData] = useState<{ asOf: string; units: any[] } | null>(null);

  useEffect(() => {
    fetch("/api/hr/performance/org/overlay")
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (json) setData(json);
      })
      .catch(() => undefined);
  }, []);

  if (!data) return null;

  return (
    <div style={cardStyle}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem", marginBottom: "0.85rem" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: typography.sizes.sm, fontWeight: 700, color: colors.indigoPrimary }}>
            Organisation Health Overlay
          </h3>
          <p style={{ margin: "0.15rem 0 0", fontSize: "12px", color: colors.textMuted }}>
            8–10 objective compliance by unit (as at {data.asOf})
          </p>
        </div>
        <button type="button" onClick={onOpenDrawer} style={btnSecondary}>
          View Org Chart
        </button>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: "0.65rem" }}>
        {(data.units ?? []).slice(0, 8).map((u: any) => (
          <div
            key={u.unitId}
            style={{
              padding: "0.65rem 0.75rem",
              borderRadius: radii.md,
              border: `1px solid ${colors.borderSubtle}`,
              backgroundColor: colors.surfaceSubtle,
              fontSize: typography.sizes.xs,
            }}
          >
            <div style={{ fontWeight: 700, color: colors.textPrimary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {u.unitName}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.3rem", fontSize: "12px", color: colors.textSecondary }}>
              <span>{u.headcount} staff</span>
              <span style={{ fontWeight: 700, color: u.coveragePct >= 80 ? "#166534" : "#b45309" }}>
                {u.coveragePct}%
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminOrganisationPanel() {
  const [asOf, setAsOf] = useState(new Date().toISOString().slice(0, 10));
  const [units, setUnits] = useState<any[]>([]);
  const [edges, setEdges] = useState<any[]>([]);
  const [validation, setValidation] = useState<any>(null);
  const [coverage, setCoverage] = useState<any>(null);
  const [delegations, setDelegations] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const [subjectEmployeeId, setSubjectEmployeeId] = useState("");
  const [objectEmployeeId, setObjectEmployeeId] = useState("");
  const [edgeType, setEdgeType] = useState("PRIMARY_MANAGER");
  const [edgeScope, setEdgeScope] = useState("ALL");
  const [edgeReason, setEdgeReason] = useState("");

  const [unitName, setUnitName] = useState("");
  const [unitType, setUnitType] = useState("DEPARTMENT");

  const loadAll = useCallback(async () => {
    setErr(null);
    const qs = `?asOf=${encodeURIComponent(asOf)}`;
    const [uRes, eRes, vRes, cRes, dRes] = await Promise.all([
      fetch(`/api/hr/performance/org/units${qs}`),
      fetch(`/api/hr/performance/org/edges${qs}`),
      fetch(`/api/hr/performance/org/validation${qs}`),
      fetch(`/api/hr/performance/org/coverage${qs}`),
      fetch("/api/hr/performance/org/delegations"),
    ]);
    if (uRes.ok) setUnits((await uRes.json()).units ?? []);
    if (eRes.ok) setEdges((await eRes.json()).edges ?? []);
    if (vRes.ok) setValidation(await vRes.json());
    if (cRes.ok) setCoverage(await cRes.json());
    if (dRes.ok) setDelegations((await dRes.json()).delegations ?? []);
  }, [asOf]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleHrisSync = async () => {
    setErr(null);
    setMsg(null);
    const res = await fetch("/api/hr/performance/org/import", { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error || "HRIS sync failed.");
      return;
    }
    setMsg(`HRIS Sync completed: ${json.edgesSynced} edges synced, ${json.conflictsDetected} conflicts.`);
    await loadAll();
  };

  const handleCreateUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName.trim()) return;
    setErr(null);
    const res = await fetch("/api/hr/performance/org/units", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: unitName.trim(), type: unitType, effectiveFrom: asOf }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(json.error || "Could not create org unit.");
      return;
    }
    setUnitName("");
    setMsg("Org unit added.");
    await loadAll();
  };

  const handleCreateEdge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectEmployeeId.trim() || !objectEmployeeId.trim()) return;
    setErr(null);
    const res = await fetch("/api/hr/performance/org/edges", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subjectEmployeeId: subjectEmployeeId.trim(),
        objectEmployeeId: objectEmployeeId.trim(),
        type: edgeType,
        scope: edgeScope,
        effectiveFrom: asOf,
        reason: edgeReason.trim() || "Org update",
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setErr(`${json.code || "ERROR"}: ${json.error}`);
      return;
    }
    setSubjectEmployeeId("");
    setObjectEmployeeId("");
    setEdgeReason("");
    setMsg("Reporting edge added.");
    await loadAll();
  };

  const handleDelegationAction = async (id: string, action: "approve" | "revoke") => {
    const res = await fetch(`/api/hr/performance/org/delegations/${encodeURIComponent(id)}/${action}`, {
      method: "POST",
    });
    if (res.ok) {
      setMsg(`Delegation ${action}d.`);
      await loadAll();
    }
  };

  const handleCloseEdge = async (edgeId: string) => {
    setErr(null);
    const res = await fetch(`/api/hr/performance/org/edges/${encodeURIComponent(edgeId)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ effectiveTo: asOf, status: "CLOSED", reason: "Closed via Admin Organisation" }),
    });
    if (res.ok) {
      setMsg("Reporting edge closed.");
      await loadAll();
    }
  };

  const handleResolveConflict = async (conflictId: string, resolution: "RESOLVED_HRIS" | "RESOLVED_LOCAL") => {
    setErr(null);
    const res = await fetch(`/api/hr/performance/org/conflicts/${encodeURIComponent(conflictId)}/resolve`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ resolution }),
    });
    if (res.ok) {
      setMsg(`Sync conflict resolved (${resolution}).`);
      await loadAll();
    }
  };

  return (
    <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: "1rem" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.75rem" }}>
        <div>
          <h3 style={{ margin: 0, fontSize: typography.sizes.base, fontWeight: 700, color: colors.indigoPrimary }}>
            Organisation Structure &amp; Reporting Lines
          </h3>
          <p style={{ margin: "0.2rem 0 0", fontSize: typography.sizes.xs, color: colors.textMuted }}>
            Manage org units, reporting lines, HRIS sync, and delegations.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
          <label style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: typography.sizes.xs, fontWeight: 600 }}>
            As at:
            <input type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} style={inputStyle} />
          </label>
          <button type="button" onClick={() => void handleHrisSync()} style={btnPrimary}>
            Sync from HRIS
          </button>
        </div>
      </div>

      {err && (
        <div style={{ padding: "0.6rem 0.85rem", borderRadius: radii.md, backgroundColor: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: typography.sizes.xs }}>
          {err}
        </div>
      )}
      {msg && (
        <div style={{ padding: "0.6rem 0.85rem", borderRadius: radii.md, backgroundColor: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", fontSize: typography.sizes.xs }}>
          {msg}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.75rem" }}>
        <div style={{ padding: "0.75rem", borderRadius: radii.md, backgroundColor: colors.surfaceSubtle, border: `1px solid ${colors.borderSubtle}` }}>
          <div style={{ fontSize: "12px", color: colors.textMuted }}>Org Units</div>
          <div style={{ fontSize: "20px", fontWeight: 800, color: colors.textPrimary }}>{units.length}</div>
        </div>
        <div style={{ padding: "0.75rem", borderRadius: radii.md, backgroundColor: colors.surfaceSubtle, border: `1px solid ${colors.borderSubtle}` }}>
          <div style={{ fontSize: "12px", color: colors.textMuted }}>Reporting Edges</div>
          <div style={{ fontSize: "20px", fontWeight: 800, color: colors.textPrimary }}>{edges.length}</div>
        </div>
        <div style={{ padding: "0.75rem", borderRadius: radii.md, backgroundColor: "#fffbeb", border: "1px solid #fde68a" }}>
          <div style={{ fontSize: "12px", color: "#92400e" }}>Missing Primary Mgr</div>
          <div style={{ fontSize: "20px", fontWeight: 800, color: "#78350f" }}>{validation?.missingPrimaryManagerCount ?? 0}</div>
        </div>
        <div style={{ padding: "0.75rem", borderRadius: radii.md, backgroundColor: "#eef2ff", border: "1px solid #c7d2fe" }}>
          <div style={{ fontSize: "12px", color: "#3730a3" }}>Below 8 Objectives</div>
          <div style={{ fontSize: "20px", fontWeight: 800, color: "#312e81" }}>{coverage?.belowMinCount ?? 0}</div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "0.85rem" }}>
        <form onSubmit={handleCreateUnit} style={{ padding: "0.9rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, display: "flex", flexDirection: "column", gap: "0.55rem" }}>
          <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textPrimary }}>Add Org Unit</div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <input
              type="text"
              placeholder="Unit Name"
              value={unitName}
              onChange={(e) => setUnitName(e.target.value)}
              style={{ ...inputStyle, flex: 1, minWidth: "120px" }}
            />
            <select value={unitType} onChange={(e) => setUnitType(e.target.value)} style={inputStyle}>
              <option value="BUSINESS_UNIT">Business Unit</option>
              <option value="DEPARTMENT">Department</option>
              <option value="TEAM">Team</option>
              <option value="COST_CENTER">Cost Center</option>
            </select>
            <button type="submit" style={btnPrimary}>Add Unit</button>
          </div>
        </form>

        <form onSubmit={handleCreateEdge} style={{ padding: "0.9rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, display: "flex", flexDirection: "column", gap: "0.55rem" }}>
          <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textPrimary }}>Add Reporting / Matrix Edge</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "0.45rem" }}>
            <input
              type="text"
              placeholder="Employee ID"
              value={subjectEmployeeId}
              onChange={(e) => setSubjectEmployeeId(e.target.value)}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder="Manager ID"
              value={objectEmployeeId}
              onChange={(e) => setObjectEmployeeId(e.target.value)}
              style={inputStyle}
            />
            <select value={edgeType} onChange={(e) => setEdgeType(e.target.value)} style={inputStyle}>
              <option value="PRIMARY_MANAGER">Primary Manager</option>
              <option value="MATRIX_MANAGER">Matrix Manager</option>
              <option value="DOTTED_LINE">Dotted Line</option>
            </select>
          </div>
          <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
            <select value={edgeScope} onChange={(e) => setEdgeScope(e.target.value)} style={inputStyle}>
              <option value="ALL">Scope: ALL</option>
              <option value="APPRAISAL">Scope: APPRAISAL</option>
              <option value="GOALS">Scope: GOALS</option>
            </select>
            <input
              type="text"
              placeholder="Reason"
              value={edgeReason}
              onChange={(e) => setEdgeReason(e.target.value)}
              style={{ ...inputStyle, flex: 1, minWidth: "120px" }}
            />
            <button type="submit" style={btnPrimary}>Add Edge</button>
          </div>
        </form>
      </div>

      {(validation?.openSyncConflicts ?? []).length > 0 && (
        <div style={{ padding: "0.85rem", borderRadius: radii.md, border: "1px solid #fde68a", backgroundColor: "#fffbeb" }}>
          <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: "#92400e", marginBottom: "0.5rem" }}>
            HRIS Sync Conflicts ({validation.openSyncConflicts.length})
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", fontSize: typography.sizes.xs }}>
            {validation.openSyncConflicts.map((c: any) => (
              <div key={c.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", backgroundColor: colors.surface, padding: "0.5rem 0.75rem", borderRadius: radii.md }}>
                <span>
                  Employee #{c.subject_employee_id}: HRIS #{c.hris_manager_id} vs Local #{c.local_manager_id}
                </span>
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  <button type="button" onClick={() => void handleResolveConflict(c.id, "RESOLVED_HRIS")} style={btnPrimary}>
                    Use HRIS
                  </button>
                  <button type="button" onClick={() => void handleResolveConflict(c.id, "RESOLVED_LOCAL")} style={btnSecondary}>
                    Keep Local
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {edges.length > 0 && (
        <div style={{ padding: "0.85rem", borderRadius: radii.md, border: `1px solid ${colors.borderSubtle}` }}>
          <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textPrimary, marginBottom: "0.5rem" }}>
            Active Reporting &amp; Matrix Edges ({edges.length})
          </div>
          <div style={{ maxHeight: "180px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: typography.sizes.xs }}>
            {edges.slice(0, 25).map((e: any) => (
              <div key={e.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.4rem 0.65rem", borderRadius: radii.md, backgroundColor: colors.surfaceSubtle }}>
                <span>
                  #{e.subject_employee_id} → #{e.object_employee_id} · <strong>{e.type}</strong> ({e.scope}) ·{" "}
                  <span style={{ color: colors.textMuted }}>{e.source}</span>
                </span>
                {!String(e.id).startsWith("hris-rl-") && (
                  <button type="button" onClick={() => void handleCloseEdge(e.id)} style={btnSecondary}>
                    Close
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {delegations.length > 0 && (
        <div style={{ padding: "0.85rem", borderRadius: radii.md, border: `1px solid ${colors.borderSubtle}` }}>
          <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textPrimary, marginBottom: "0.5rem" }}>
            Delegations ({delegations.length})
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "0.35rem", fontSize: typography.sizes.xs }}>
            {delegations.map((d: any) => (
              <div key={d.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "0.45rem 0.65rem", borderRadius: radii.md, backgroundColor: colors.surfaceSubtle }}>
                <span>
                  #{d.delegator_id} → #{d.delegate_id} ({d.start_date} to {d.end_date}) · <strong>{d.status}</strong>
                </span>
                <div style={{ display: "flex", gap: "0.4rem" }}>
                  {d.status === "PROPOSED" && (
                    <button type="button" onClick={() => void handleDelegationAction(d.id, "approve")} style={btnPrimary}>
                      Approve
                    </button>
                  )}
                  {d.status !== "REVOKED" && (
                    <button type="button" onClick={() => void handleDelegationAction(d.id, "revoke")} style={btnSecondary}>
                      Revoke
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
