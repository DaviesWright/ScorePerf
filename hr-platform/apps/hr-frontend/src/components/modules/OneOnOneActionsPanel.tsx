"use client";

import React, { useEffect, useMemo, useState } from "react";
import { calculateKeyResultScore, resolveEffectiveTaskWeight } from "@hr-platform/shared";
import { colors, radii, shadows, space, typography } from "../../design-system/tokens";
import { Badge, type BadgeVariant } from "../../design-system/Badge";
import { Button } from "../../design-system/Button";
import { DataTable, type Column } from "../../design-system/DataTable";
import { call } from "./assetApi";

export type UiActionStatus = "open" | "in_progress" | "completed" | "cancelled";
export type UiLinkApproval = "pending" | "approved" | "rejected";

export interface UiKrOption {
  id: string;
  title: string;
  metricScore?: number;
  objectiveTitle?: string;
  taskWeightPct?: number;
}

export interface UiActionKrLink {
  id: number;
  krId: string;
  approvalStatus: UiLinkApproval;
}

export interface UiOneOnOneAction {
  id: number;
  title: string;
  assigneeName: string;
  dueDate: string;
  priority: "low" | "medium" | "high";
  status: UiActionStatus;
  cancelledReason?: string;
  links: UiActionKrLink[];
}

interface Props {
  mode: "manager" | "employee";
  realSession?: boolean;
  employeeName?: string;
  keyResults?: UiKrOption[];
  periodDefaultTcwPct?: number;
}

const DEFAULT_KRS: UiKrOption[] = [
  { id: "KR-1", title: "Improve client onboarding", metricScore: 70, objectiveTitle: "Client Onboarding Excellence" },
  { id: "KR-2", title: "Maintain 99.9% platform SLA", metricScore: 90, objectiveTitle: "Operational Reliability" },
];

const SEEDED_ACTIONS: UiOneOnOneAction[] = [
  {
    id: 101,
    title: "Publish enterprise onboarding checklist",
    assigneeName: "Philip Aryee",
    dueDate: "2026-12-10",
    priority: "high",
    status: "completed",
    links: [{ id: 1, krId: "KR-1", approvalStatus: "approved" }],
  },
  {
    id: 102,
    title: "Run client handoff dry-run with Accra delivery",
    assigneeName: "Philip Aryee",
    dueDate: "2026-12-15",
    priority: "medium",
    status: "completed",
    links: [{ id: 2, krId: "KR-1", approvalStatus: "approved" }],
  },
  {
    id: 103,
    title: "Automate welcome kit provisioning",
    assigneeName: "Philip Aryee",
    dueDate: "2026-11-20",
    priority: "medium",
    status: "open", // overdue relative to 2026-12-02
    links: [{ id: 3, krId: "KR-1", approvalStatus: "approved" }],
  },
  {
    id: 104,
    title: "Document escalation SLA runbook",
    assigneeName: "Philip Aryee",
    dueDate: "2026-12-18",
    priority: "low",
    status: "completed",
    links: [], // unlinked completed action (Q7 governance alert)
  },
  {
    id: 105,
    title: "Align latency alerts with SRE rotation",
    assigneeName: "Philip Aryee",
    dueDate: "2026-12-20",
    priority: "medium",
    status: "in_progress",
    links: [{ id: 4, krId: "KR-2", approvalStatus: "pending" }],
  },
];

function deriveUiStatus(status: UiActionStatus, dueDate: string, todayIso: string): UiActionStatus | "overdue" {
  if ((status === "open" || status === "in_progress") && dueDate < todayIso) return "overdue";
  return status;
}

const STATUS_BADGE: Record<UiActionStatus | "overdue", { label: string; variant: BadgeVariant }> = {
  open: { label: "Open", variant: "neutral" },
  in_progress: { label: "In Progress", variant: "info" },
  completed: { label: "Completed", variant: "success" },
  overdue: { label: "Overdue", variant: "error" },
  cancelled: { label: "Cancelled", variant: "neutral" },
};

export const OneOnOneActionsPanel: React.FC<Props> = ({
  mode,
  realSession = false,
  employeeName = "Philip Aryee",
  keyResults = DEFAULT_KRS,
  periodDefaultTcwPct = 30,
}) => {
  const krList = keyResults.length > 0 ? keyResults : DEFAULT_KRS;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [actions, setActions] = useState<UiOneOnOneAction[]>(SEEDED_ACTIONS);
  const [filter, setFilter] = useState<"all" | "unlinked" | "overdue" | "pending">("all");
  const [newTitle, setNewTitle] = useState("");
  const [newDueDate, setNewDueDate] = useState(todayIso);
  const [newKrId, setNewKrId] = useState<string>(krList[0]?.id ?? "");
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!realSession) return;
    let cancelled = false;
    call<{ actions: any[] }>("GET", "one-on-ones").then((res) => {
      if (cancelled || !res.ok || !Array.isArray(res.data.actions)) return;
      if (res.data.actions.length === 0) return;
      setActions(
        res.data.actions.map((a) => ({
          id: Number(a.id),
          title: String(a.title),
          assigneeName: employeeName,
          dueDate: String(a.due_date ?? todayIso).slice(0, 10),
          priority: (a.priority ?? "medium") as "low" | "medium" | "high",
          status: (a.status ?? "open") as UiActionStatus,
          cancelledReason: a.cancelled_reason ?? undefined,
          links: (a.krLinks ?? []).map((l: any) => ({
            id: Number(l.id),
            krId: String(l.kr_id),
            approvalStatus: (l.approval_status ?? "approved") as UiLinkApproval,
          })),
        })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, [realSession, employeeName, todayIso]);

  const unlinkedCompletedCount = useMemo(
    () =>
      actions.filter(
        (a) => a.status === "completed" && !a.links.some((l) => l.approvalStatus === "approved"),
      ).length,
    [actions],
  );
  const overdueCount = useMemo(
    () => actions.filter((a) => deriveUiStatus(a.status, a.dueDate, todayIso) === "overdue").length,
    [actions, todayIso],
  );
  const pendingApprovalCount = useMemo(
    () => actions.filter((a) => a.links.some((l) => l.approvalStatus === "pending")).length,
    [actions],
  );

  const visibleActions = useMemo(() => {
    return actions.filter((a) => {
      if (filter === "unlinked") {
        return a.status !== "cancelled" && !a.links.some((l) => l.approvalStatus === "approved");
      }
      if (filter === "overdue") return deriveUiStatus(a.status, a.dueDate, todayIso) === "overdue";
      if (filter === "pending") return a.links.some((l) => l.approvalStatus === "pending");
      return true;
    });
  }, [actions, filter, todayIso]);

  // Compute live Task Component & KR Score for each KR using shared @hr-platform/shared engine
  const krSummaries = useMemo(() => {
    return krList.map((kr) => {
      let completed = 0;
      let total = 0;
      for (const a of actions) {
        if (a.status === "cancelled") continue;
        const hasApprovedLink = a.links.some((l) => l.krId === kr.id && l.approvalStatus === "approved");
        if (!hasApprovedLink) continue;
        total += 1;
        if (a.status === "completed") completed += 1;
      }
      const effectiveTcw = resolveEffectiveTaskWeight({
        objectiveOverridePct: kr.taskWeightPct,
        periodDefaultPct: periodDefaultTcwPct,
      });
      const metricScore = kr.metricScore ?? 75;
      const result = calculateKeyResultScore(
        {
          id: kr.id,
          title: kr.title,
          metricType: "percentage",
          target: 100,
          actual: metricScore,
          weight: 1,
          streams: {
            metric: { actual: metricScore, target: 100 },
            task: { completedTasks: completed, plannedTasks: total },
          },
        },
        { taskWeightPct: effectiveTcw },
      );
      return {
        kr,
        completed,
        total,
        effectiveTcw,
        score: result.score,
        breakdown: result.breakdown,
      };
    });
  }, [krList, actions, periodDefaultTcwPct]);

  const handleToggleComplete = async (item: UiOneOnOneAction) => {
    const nextStatus: UiActionStatus = item.status === "completed" ? "open" : "completed";
    setActions((prev) => prev.map((a) => (a.id === item.id ? { ...a, status: nextStatus } : a)));
    if (realSession) {
      await call("PATCH", `one-on-ones/actions/${item.id}/status`, { status: nextStatus });
    }
    setFeedback(`Action "${item.title}" marked ${nextStatus === "completed" ? "Completed" : "Open"}; KR scores recalculated.`);
  };

  const handleCancelAction = async (item: UiOneOnOneAction) => {
    const reason = "Reprioritised during 1:1 review";
    setActions((prev) =>
      prev.map((a) => (a.id === item.id ? { ...a, status: "cancelled", cancelledReason: reason } : a)),
    );
    if (realSession) {
      await call("PATCH", `one-on-ones/actions/${item.id}/status`, { status: "cancelled", reason });
    }
    setFeedback(`Action "${item.title}" cancelled and excluded from KR numerator & denominator.`);
  };

  const handleLinkAction = async (item: UiOneOnOneAction, krId: string) => {
    if (!krId) return;
    const approvalStatus: UiLinkApproval = mode === "manager" ? "approved" : "pending";
    const nextLinkId = Math.max(0, ...actions.flatMap((a) => a.links.map((l) => l.id))) + 1;
    setActions((prev) =>
      prev.map((a) =>
        a.id === item.id && !a.links.some((l) => l.krId === krId)
          ? { ...a, links: [...a.links, { id: nextLinkId, krId, approvalStatus }] }
          : a,
      ),
    );
    if (realSession) {
      await call("POST", `one-on-ones/actions/${item.id}/links`, { action: "link", krId });
    }
    setFeedback(
      approvalStatus === "pending"
        ? `Proposed link to ${krId} sent to manager for approval.`
        : `Linked "${item.title}" to ${krId}.`,
    );
  };

  const handleDecision = async (item: UiOneOnOneAction, linkId: number, decision: "approve" | "reject") => {
    const nextStatus: UiLinkApproval = decision === "approve" ? "approved" : "rejected";
    setActions((prev) =>
      prev.map((a) =>
        a.id === item.id
          ? { ...a, links: a.links.map((l) => (l.id === linkId ? { ...l, approvalStatus: nextStatus } : l)) }
          : a,
      ),
    );
    if (realSession) {
      await call("POST", `one-on-ones/actions/${item.id}/links/${linkId}/decision`, { decision });
    }
    setFeedback(`KR link ${decision === "approve" ? "approved" : "rejected"}.`);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 2) return;
    const nextId = Math.max(0, ...actions.map((a) => a.id)) + 1;
    const approvalStatus: UiLinkApproval = mode === "manager" ? "approved" : "pending";
    const created: UiOneOnOneAction = {
      id: nextId,
      title: newTitle.trim(),
      assigneeName: employeeName,
      dueDate: newDueDate,
      priority: "medium",
      status: "open",
      links: newKrId ? [{ id: nextId * 10, krId: newKrId, approvalStatus }] : [],
    };
    setActions((prev) => [created, ...prev]);
    if (realSession) {
      await call("POST", "one-on-ones/actions", {
        periodId: "2026-Q4",
        title: created.title,
        assigneeId: 1,
        dueDate: created.dueDate,
        krIds: newKrId ? [newKrId] : [],
      });
    }
    setNewTitle("");
    setFeedback(`Added 1:1 action item "${created.title}".`);
  };

  const exportEvidenceCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const rows = actions.map((a) =>
      [
        a.id,
        a.title,
        a.assigneeName,
        a.dueDate,
        deriveUiStatus(a.status, a.dueDate, todayIso),
        a.links.map((l) => `${l.krId}(${l.approvalStatus})`).join("; ") || "Unlinked",
      ]
        .map((x) => esc(String(x)))
        .join(","),
    );
    const csv = ["ID,ACTION_TITLE,ASSIGNEE,DUE_DATE,STATUS,KR_LINKS", ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `one_on_one_kr_evidence_${todayIso}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  const columns: Column<UiOneOnOneAction>[] = [
    {
      header: "Action item",
      sortValue: (a) => a.title,
      accessor: (a) => (
        <div>
          <div style={{ fontWeight: typography.weights.semibold, color: colors.textPrimary, fontSize: typography.sizes.sm }}>
            {a.title}
          </div>
          <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted, ...typography.tabularNums }}>
            {a.assigneeName} · Due {a.dueDate}
          </div>
        </div>
      ),
    },
    {
      header: "Linked Key Result(s)",
      accessor: (a) => {
        if (a.links.length === 0) {
          return (
            <div style={{ display: "flex", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
              <Badge variant="warning" size="sm">Unlinked</Badge>
              {krList[0] && a.status !== "cancelled" && (
                <Button variant="ghost" size="sm" type="button" onClick={() => handleLinkAction(a, krList[0].id)}>
                  {mode === "manager" ? `Link ${krList[0].id}` : `Propose ${krList[0].id}`}
                </Button>
              )}
            </div>
          );
        }
        return (
          <div style={{ display: "flex", flexWrap: "wrap", gap: space[1], alignItems: "center" }}>
            {a.links.map((l) => {
              const krTitle = krList.find((k) => k.id === l.krId)?.title ?? l.krId;
              return (
                <span key={l.id} style={{ display: "inline-flex", alignItems: "center", gap: space[1] }}>
                  <Badge
                    variant={l.approvalStatus === "approved" ? "info" : l.approvalStatus === "pending" ? "warning" : "error"}
                    size="sm"
                  >
                    {l.krId}: {krTitle} ({l.approvalStatus})
                  </Badge>
                  {mode === "manager" && l.approvalStatus === "pending" && (
                    <>
                      <Button variant="outline" size="sm" type="button" onClick={() => handleDecision(a, l.id, "approve")}>
                        Approve
                      </Button>
                      <Button variant="ghost" size="sm" type="button" onClick={() => handleDecision(a, l.id, "reject")}>
                        Reject
                      </Button>
                    </>
                  )}
                </span>
              );
            })}
          </div>
        );
      },
    },
    {
      header: "Status",
      sortValue: (a) => deriveUiStatus(a.status, a.dueDate, todayIso),
      accessor: (a) => {
        const st = deriveUiStatus(a.status, a.dueDate, todayIso);
        const cfg = STATUS_BADGE[st];
        return (
          <Badge variant={cfg.variant} size="sm" dot>
            {cfg.label}
          </Badge>
        );
      },
    },
    {
      header: "Actions",
      align: "right",
      accessor: (a) => (
        <div style={{ display: "inline-flex", gap: space[1], flexWrap: "wrap", justifyContent: "flex-end" }}>
          {a.status !== "cancelled" && (
            <Button
              variant={a.status === "completed" ? "outline" : "primary"}
              size="sm"
              type="button"
              onClick={() => handleToggleComplete(a)}
            >
              {a.status === "completed" ? "Reopen" : "Complete"}
            </Button>
          )}
          {mode === "manager" && a.status !== "cancelled" && a.status !== "completed" && (
            <Button variant="ghost" size="sm" type="button" onClick={() => handleCancelAction(a)}>
              Cancel
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <section
      aria-label="1:1 Action Items and Key Result Linkage"
      style={{
        marginTop: space[5],
        backgroundColor: colors.surface,
        border: `1px solid ${colors.border}`,
        borderTop: `3px solid ${colors.indigoAccent}`,
        borderRadius: radii.lg,
        padding: space[5],
        boxShadow: shadows.xs,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: space[3], marginBottom: space[4] }}>
        <div>
          <h3 style={{ margin: 0, fontSize: typography.sizes.base, fontWeight: typography.weights.bold, color: colors.textPrimary }}>
            1:1 Meeting Actions &amp; Key Result Contribution
          </h3>
          <p style={{ margin: `${space[1]} 0 0 0`, fontSize: typography.sizes.xs, color: colors.textMuted }}>
            Completed approved actions feed the Task Contribution Weight (default {periodDefaultTcwPct}%) of linked Key Results.
          </p>
        </div>
        <Button variant="outline" size="sm" type="button" onClick={exportEvidenceCsv}>
          Export Evidence Trail (CSV)
        </Button>
      </div>

      {mode === "manager" && (unlinkedCompletedCount > 0 || overdueCount > 0 || pendingApprovalCount > 0) && (
        <div
          role="status"
          style={{
            marginBottom: space[4],
            padding: `${space[3]} ${space[4]}`,
            borderRadius: radii.md,
            backgroundColor: colors.warningBg,
            border: `1px solid ${colors.warningBorder}`,
            color: colors.peachDark,
            fontSize: typography.sizes.xs,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: space[2],
            ...typography.tabularNums,
          }}
        >
          <span>
            Governance alerts: <strong>{unlinkedCompletedCount}</strong> unlinked completed action(s) ·{" "}
            <strong>{overdueCount}</strong> overdue · <strong>{pendingApprovalCount}</strong> pending KR link approval
          </span>
          <div style={{ display: "flex", gap: space[1], flexWrap: "wrap" }}>
            {(["all", "unlinked", "overdue", "pending"] as const).map((f) => (
              <Button key={f} variant={filter === f ? "primary" : "outline"} size="sm" type="button" onClick={() => setFilter(f)}>
                {f === "all" ? "All" : f === "unlinked" ? "Unlinked" : f === "overdue" ? "Overdue" : "Pending"}
              </Button>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          style={{
            marginBottom: space[3],
            padding: `${space[2]} ${space[3]}`,
            borderRadius: radii.md,
            backgroundColor: colors.successBg,
            border: `1px solid ${colors.successBorder}`,
            color: colors.success,
            fontSize: typography.sizes.xs,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{feedback}</span>
          <button
            type="button"
            aria-label="Dismiss action update"
            onClick={() => setFeedback(null)}
            style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Live KR Score Explainer Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: space[3], marginBottom: space[4] }}>
        {krSummaries.map((item) => (
          <div
            key={item.kr.id}
            style={{
              backgroundColor: colors.surfaceSubtle,
              border: `1px solid ${colors.border}`,
              borderRadius: radii.md,
              padding: space[3],
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: space[2] }}>
              <span style={{ fontSize: typography.sizes.xs, fontWeight: typography.weights.bold, color: colors.textPrimary }}>
                {item.kr.id} · {item.kr.title}
              </span>
              <span style={{ fontSize: typography.sizes.base, fontWeight: typography.weights.bold, color: colors.indigoPrimary, ...typography.tabularNums }}>
                {item.score}%
              </span>
            </div>
            <div style={{ fontSize: typography.sizes.xs, color: colors.textSecondary, marginTop: space[1], ...typography.tabularNums }}>
              {item.completed} of {item.total} linked actions completed · TCW {item.effectiveTcw}%
            </div>
          </div>
        ))}
      </div>

      {/* Add 1:1 Action Item */}
      <form
        onSubmit={handleCreate}
        style={{ display: "flex", gap: space[2], flexWrap: "wrap", marginBottom: space[4], alignItems: "center" }}
      >
        <input
          type="text"
          aria-label="New 1:1 action item title"
          placeholder="Add 1:1 action item..."
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          style={{
            flex: "1 1 220px",
            minWidth: 0,
            padding: "0.45rem 0.75rem",
            borderRadius: radii.md,
            border: `1px solid ${colors.border}`,
            fontSize: typography.sizes.sm,
            color: colors.textPrimary,
          }}
        />
        <input
          type="date"
          aria-label="Action item due date"
          value={newDueDate}
          onChange={(e) => setNewDueDate(e.target.value)}
          style={{
            padding: "0.45rem 0.65rem",
            borderRadius: radii.md,
            border: `1px solid ${colors.border}`,
            fontSize: typography.sizes.xs,
            color: colors.textPrimary,
          }}
        />
        <select
          aria-label="Link action to Key Result"
          value={newKrId}
          onChange={(e) => setNewKrId(e.target.value)}
          style={{
            padding: "0.45rem 0.65rem",
            borderRadius: radii.md,
            border: `1px solid ${colors.border}`,
            fontSize: typography.sizes.xs,
            color: colors.textPrimary,
            backgroundColor: colors.surface,
          }}
        >
          <option value="">No KR link</option>
          {krList.map((k) => (
            <option key={k.id} value={k.id}>
              {k.id} · {k.title}
            </option>
          ))}
        </select>
        <Button variant="primary" size="sm" type="submit" disabled={newTitle.trim().length < 2}>
          Add Action
        </Button>
      </form>

      <DataTable
        columns={columns}
        data={visibleActions}
        keyExtractor={(a) => a.id}
        density="compact"
        emptyMessage="No 1:1 action items match this filter."
      />
    </section>
  );
};
