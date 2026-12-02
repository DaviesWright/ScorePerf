import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import {
  canLinkActionToKr,
  computeKrActionCounts,
  createOneOnOneActionRoutes,
  deriveActionStatus,
} from "../src/one-on-one-actions-routes.ts";
import { createPerformanceCoreRoutes } from "../src/performance-core-routes.ts";

describe("1:1 Action Items -> KR Linkage Domain Rules & Routes", () => {
  it("derives overdue only for open/in_progress past dueDate", () => {
    assert.equal(deriveActionStatus("open", "2026-11-01", "2026-11-05"), "overdue");
    assert.equal(deriveActionStatus("in_progress", "2026-11-01", "2026-11-05"), "overdue");
    assert.equal(deriveActionStatus("completed", "2026-11-01", "2026-11-05"), "completed");
    assert.equal(deriveActionStatus("cancelled", "2026-11-01", "2026-11-05"), "cancelled");
    assert.equal(deriveActionStatus("open", "2026-11-10", "2026-11-05"), "open");
  });

  it("enforces active period (Q10), period close lock (BR-07), and KR owner match (BR-14)", () => {
    assert.deepEqual(
      canLinkActionToKr({
        assigneeId: 10,
        krOwnerId: 10,
        actionPeriodId: "2026-Q4",
        krPeriodId: "2026-Q4",
        periodStatus: "open",
      }),
      { ok: true },
    );

    const closed = canLinkActionToKr({
      assigneeId: 10,
      krOwnerId: 10,
      actionPeriodId: "2026-Q4",
      krPeriodId: "2026-Q4",
      periodStatus: "closed",
    });
    assert.equal(closed.ok, false);
    if (!closed.ok) assert.equal(closed.code, "PERIOD_CLOSED");

    const priorPeriod = canLinkActionToKr({
      assigneeId: 10,
      krOwnerId: 10,
      actionPeriodId: "2026-Q3",
      krPeriodId: "2026-Q4",
    });
    assert.equal(priorPeriod.ok, false);
    if (!priorPeriod.ok) assert.equal(priorPeriod.code, "PERIOD_MISMATCH");

    const wrongOwner = canLinkActionToKr({
      assigneeId: 10,
      krOwnerId: 11,
      actionPeriodId: "2026-Q4",
      krPeriodId: "2026-Q4",
    });
    assert.equal(wrongOwner.ok, false);
    if (!wrongOwner.ok) assert.equal(wrongOwner.code, "KR_OWNER_MISMATCH");
  });

  it("computes KR counts: excludes cancelled/pending, keeps overdue in denominator, counts multi-KR fully (Q3/Q4/Q6)", () => {
    const actions = new Map([
      [1, { id: 1, assigneeId: 10, periodId: "Q4", dueDate: "2026-12-01", status: "completed" as const }],
      [2, { id: 2, assigneeId: 10, periodId: "Q4", dueDate: "2026-11-01", status: "open" as const }], // overdue
      [3, { id: 3, assigneeId: 10, periodId: "Q4", dueDate: "2026-12-10", status: "cancelled" as const }],
      [4, { id: 4, assigneeId: 10, periodId: "Q4", dueDate: "2026-12-10", status: "completed" as const }],
    ]);
    const links = [
      { id: 1, actionItemId: 1, krId: "KR-1", approvalStatus: "approved" as const },
      { id: 2, actionItemId: 1, krId: "KR-2", approvalStatus: "approved" as const }, // multi-KR
      { id: 3, actionItemId: 2, krId: "KR-1", approvalStatus: "approved" as const },
      { id: 4, actionItemId: 3, krId: "KR-1", approvalStatus: "approved" as const }, // cancelled -> excluded
      { id: 5, actionItemId: 4, krId: "KR-1", approvalStatus: "pending" as const }, // pending -> excluded
    ];

    assert.deepEqual(computeKrActionCounts("KR-1", links, actions), {
      completedActions: 1,
      totalLinkedActions: 2,
    });
    assert.deepEqual(computeKrActionCounts("KR-2", links, actions), {
      completedActions: 1,
      totalLinkedActions: 1,
    });
  });

  it("sets employee-proposed KR links to pending (Q6) and blocks employee link approval with 403", async () => {
    const mockSql = (strings: TemplateStringsArray) => {
      const q = strings.join(" ");
      if (q.includes("INSERT INTO one_on_one_action_items")) {
        return Promise.resolve([{ id: 42, title: "Draft SLA", assignee_id: 21, period_id: "2026-Q4" }]);
      }
      if (q.includes("INSERT INTO action_item_kr_links")) return Promise.resolve([{ id: 7 }]);
      return Promise.resolve([]);
    };

    const empApp = new Hono<any>();
    empApp.use("*", async (c, next) => {
      c.set("tenant", { companyId: 1, userId: 21, role: "employee" });
      await next();
    });
    empApp.route("/", createOneOnOneActionRoutes(() => mockSql));

    const createRes = await empApp.request("/api/v1/one-on-ones/actions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        periodId: "2026-Q4",
        title: "Draft SLA",
        assigneeId: 21,
        dueDate: "2026-12-15",
        krIds: ["KR-1"],
      }),
    });
    assert.equal(createRes.status, 201);
    assert.equal(((await createRes.json()) as any).linkApprovalStatus, "pending");

    const approveAttempt = await empApp.request("/api/v1/one-on-ones/actions/42/links/7/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approve" }),
    });
    assert.equal(approveAttempt.status, 403);
  });

  it("allows governance-alerts for managers & HR (Q7) and blocks employees", async () => {
    const mockSql = () => Promise.resolve([]);
    const makeApp = (role: string) => {
      const app = new Hono<any>();
      app.use("*", async (c, next) => {
        c.set("tenant", { companyId: 1, userId: 5, role });
        await next();
      });
      app.route("/", createOneOnOneActionRoutes(() => mockSql));
      return app;
    };

    assert.equal((await makeApp("employee").request("/api/v1/one-on-ones/governance-alerts")).status, 403);
    assert.equal((await makeApp("line_manager").request("/api/v1/one-on-ones/governance-alerts")).status, 200);
    assert.equal((await makeApp("hr_admin").request("/api/v1/one-on-ones/governance-alerts")).status, 200);
  });

  it("enforces TCW post-start reason (Q9) and period-close lock (FR-CF-03)", async () => {
    const mockSql = () => Promise.resolve([]);
    const hrApp = new Hono<any>();
    hrApp.use("*", async (c, next) => {
      c.set("tenant", { companyId: 1, userId: 3, role: "hr_admin" });
      await next();
    });
    hrApp.route("/", createPerformanceCoreRoutes(() => mockSql));

    const noReason = await hrApp.request("/api/v1/performance/settings/task-weight", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goalId: "O1", taskWeightPct: 40, periodStarted: true }),
    });
    assert.equal(noReason.status, 400);

    const withReason = await hrApp.request("/api/v1/performance/settings/task-weight", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        goalId: "O1",
        taskWeightPct: 40,
        periodStarted: true,
        reason: "Q4 calibration policy alignment",
      }),
    });
    assert.equal(withReason.status, 200);

    const closedNoEx = await hrApp.request("/api/v1/performance/settings/task-weight", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ goalId: "O1", taskWeightPct: 40, periodClosed: true }),
    });
    assert.equal(closedNoEx.status, 403);
  });
});
