import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import type { TenantContext } from "./auth";
import type { Env } from "./index";

export type ActionItemStatus = "open" | "in_progress" | "completed" | "cancelled";
export type DerivedActionItemStatus = ActionItemStatus | "overdue";
export type KrLinkApprovalStatus = "pending" | "approved" | "rejected";

export interface ActionItemRecord {
  id: number;
  assigneeId: number;
  periodId: string;
  dueDate: string;
  status: ActionItemStatus;
}

export interface ActionKrLinkRecord {
  id: number;
  actionItemId: number;
  krId: string;
  approvalStatus: KrLinkApprovalStatus;
}

// ---------- Pure Business Rules (§2–§4, Q1–Q10) ----------

/**
 * FR-AI-05 & FR-RC-04: Derives `overdue` when dueDate has passed without completion/cancellation.
 */
export function deriveActionStatus(
  status: ActionItemStatus,
  dueDateIso: string,
  todayIso: string = new Date().toISOString().slice(0, 10),
): DerivedActionItemStatus {
  if ((status === "open" || status === "in_progress") && dueDateIso < todayIso) {
    return "overdue";
  }
  return status;
}

/**
 * FR-LK-04 & BR-14: Prevents linking an action item to a KR owned by a different employee.
 */
export function canLinkActionToKr(opts: {
  assigneeId: number;
  krOwnerId: number;
  actionPeriodId: string;
  krPeriodId: string;
  periodStatus?: "open" | "closed";
  exceptionReason?: string;
}): { ok: true } | { ok: false; code: string; message: string } {
  if (opts.periodStatus === "closed" && !(opts.exceptionReason && opts.exceptionReason.trim().length >= 5)) {
    return {
      ok: false,
      code: "PERIOD_CLOSED",
      message: "Cannot modify KR links in a closed period without an exception reason.",
    };
  }
  if (opts.actionPeriodId !== opts.krPeriodId) {
    return {
      ok: false,
      code: "PERIOD_MISMATCH",
      message: "Prior-period 1:1 actions cannot be linked to current-period KRs (Q10).",
    };
  }
  if (opts.assigneeId !== opts.krOwnerId) {
    return {
      ok: false,
      code: "KR_OWNER_MISMATCH",
      message: "Action item can only be linked to a Key Result owned by its assignee.",
    };
  }
  return { ok: true };
}

/**
 * FR-CP-02, FR-CP-03, BR-02, BR-03, BR-05, Q3, Q4:
 * Computes completed and total linked actions for a KR.
 * - Counts only `approved` links.
 * - Excludes `cancelled` actions from both numerator and denominator (BR-03).
 * - Overdue actions remain in the denominator (BR-05 / Q4).
 * - Multi-KR actions count fully in each linked KR (BR-02 / Q3).
 */
export function computeKrActionCounts(
  krId: string,
  links: ActionKrLinkRecord[],
  actionsById: Map<number, ActionItemRecord>,
): { completedActions: number; totalLinkedActions: number } {
  let completedActions = 0;
  let totalLinkedActions = 0;
  for (const link of links) {
    if (link.krId !== krId || link.approvalStatus !== "approved") continue;
    const action = actionsById.get(link.actionItemId);
    if (!action || action.status === "cancelled") continue;
    totalLinkedActions += 1;
    if (action.status === "completed") completedActions += 1;
  }
  return { completedActions, totalLinkedActions };
}

// ---------- Validation Schemas ----------

const CreateMeetingBody = z.object({
  employeeId: z.number().int().positive(),
  managerId: z.number().int().positive().optional(),
  periodId: z.string().trim().min(1).max(64),
  meetingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().max(4000).default(""),
});

const CreateActionBody = z.object({
  meetingId: z.number().int().positive().nullable().optional(),
  periodId: z.string().trim().min(1).max(64),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().max(2000).default(""),
  assigneeId: z.number().int().positive(),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  priority: z.enum(["low", "medium", "high"]).default("medium"),
  projectId: z.number().int().positive().nullable().optional(),
  krIds: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  requireLinkApproval: z.boolean().default(true),
});

const UpdateLinkBody = z.object({
  action: z.enum(["link", "unlink"]),
  krId: z.string().trim().min(1).max(120),
  krOwnerId: z.number().int().positive().optional(),
  krPeriodId: z.string().trim().min(1).max(64).optional(),
  periodStatus: z.enum(["open", "closed"]).default("open"),
  exceptionReason: z.string().trim().max(500).optional(),
  requireApproval: z.boolean().default(true),
});

const LinkDecisionBody = z.object({
  decision: z.enum(["approve", "reject"]),
});

const UpdateStatusBody = z.object({
  status: z.enum(["open", "in_progress", "completed", "cancelled"]),
  reason: z.string().trim().max(500).optional(),
});

const ReassignBody = z.object({
  toEmployeeId: z.number().int().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  reason: z.string().trim().min(5).max(500),
  newKrIds: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
});

type AppEnv = { Bindings: Env; Variables: { tenant: TenantContext } };

function isHrRole(role: string): boolean {
  const r = (role || "").toLowerCase();
  return r === "hr_admin" || r === "hr_manager" || r === "hr_director" || r === "super_admin";
}

function isManagerOrHr(role: string): boolean {
  const r = (role || "").toLowerCase();
  return isHrRole(r) || r === "line_manager" || r === "department_head" || r === "division_head" || r === "executive";
}

async function writeAudit(
  sql: any,
  entry: {
    companyId: number;
    actorId: number;
    actorRole: string;
    entityType: "meeting" | "action_item" | "kr_link" | "tcw_config";
    entityId: string | number;
    action: string;
    before?: unknown;
    after?: unknown;
    reason?: string | null;
  },
) {
  await sql`
    INSERT INTO one_on_one_audit_events (
      company_id, actor_employee_id, actor_role, entity_type, entity_id, action, before_json, after_json, reason
    ) VALUES (
      ${entry.companyId},
      ${entry.actorId},
      ${entry.actorRole},
      ${entry.entityType},
      ${String(entry.entityId)},
      ${entry.action},
      ${entry.before === undefined ? null : JSON.stringify(entry.before)},
      ${entry.after === undefined ? null : JSON.stringify(entry.after)},
      ${entry.reason ?? null}
    )
  `;
}

export function createOneOnOneActionRoutes(getSql: (env: Env) => any) {
  const app = new Hono<AppEnv>();

  // 1. Role-scoped list of 1:1 meetings, action items (with derived overdue), and KR links
  app.get("/api/v1/one-on-ones", async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    const periodId = c.req.query("periodId");
    const sql = getSql(c.env);
    const hr = isHrRole(role);
    const mgr = isManagerOrHr(role);

    const actions = hr
      ? await sql`
          SELECT * FROM one_on_one_action_items
          WHERE company_id = ${companyId}
            AND (${periodId ?? null}::text IS NULL OR period_id = ${periodId ?? null})
          ORDER BY due_date ASC, id DESC`
      : mgr
        ? await sql`
            SELECT a.* FROM one_on_one_action_items a
            LEFT JOIN employees e ON e.id = a.assignee_id AND e.company_id = a.company_id
            WHERE a.company_id = ${companyId}
              AND (a.assignee_id = ${userId} OR e.manager_id = ${userId} OR a.creator_id = ${userId})
              AND (${periodId ?? null}::text IS NULL OR a.period_id = ${periodId ?? null})
            ORDER BY a.due_date ASC, a.id DESC`
        : await sql`
            SELECT * FROM one_on_one_action_items
            WHERE company_id = ${companyId} AND assignee_id = ${userId}
              AND (${periodId ?? null}::text IS NULL OR period_id = ${periodId ?? null})
            ORDER BY due_date ASC, id DESC`;

    const actionIds = actions.map((a: any) => Number(a.id));
    const links = actionIds.length
      ? await sql`
          SELECT * FROM action_item_kr_links
          WHERE company_id = ${companyId} AND action_item_id = ANY(${actionIds})`
      : [];

    const todayIso = new Date().toISOString().slice(0, 10);
    return c.json({
      actions: actions.map((a: any) => ({
        ...a,
        derivedStatus: deriveActionStatus(a.status, String(a.due_date).slice(0, 10), todayIso),
        krLinks: links.filter((l: any) => Number(l.action_item_id) === Number(a.id)),
      })),
    });
  });

  // 2. Create 1:1 meeting record
  app.post("/api/v1/one-on-ones", zValidator("json", CreateMeetingBody), async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    const body = c.req.valid("json");
    if (!isManagerOrHr(role) && body.employeeId !== userId) {
      return c.json({ error: "Employees can only create 1:1 records for themselves." }, 403);
    }
    const sql = getSql(c.env);
    const managerId = body.managerId ?? userId;
    const [meeting] = await sql`
      INSERT INTO one_on_one_meetings (company_id, manager_id, employee_id, period_id, meeting_date, notes, created_by)
      VALUES (${companyId}, ${managerId}, ${body.employeeId}, ${body.periodId}, ${body.meetingDate ?? new Date().toISOString().slice(0, 10)}, ${body.notes}, ${userId})
      RETURNING *`;
    await writeAudit(sql, {
      companyId, actorId: userId, actorRole: role, entityType: "meeting", entityId: meeting.id,
      action: "CREATE", after: meeting,
    });
    return c.json({ meeting }, 201);
  });

  // 3. Create action item (with optional KR links; employee links default pending per Q6)
  app.post("/api/v1/one-on-ones/actions", zValidator("json", CreateActionBody), async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    const body = c.req.valid("json");
    if (!isManagerOrHr(role) && body.assigneeId !== userId) {
      return c.json({ error: "Employees can only create action items assigned to themselves." }, 403);
    }
    const sql = getSql(c.env);
    const [created] = await sql`
      INSERT INTO one_on_one_action_items (
        company_id, meeting_id, period_id, title, description, assignee_id, creator_id, due_date, priority, project_id
      ) VALUES (
        ${companyId}, ${body.meetingId ?? null}, ${body.periodId}, ${body.title}, ${body.description},
        ${body.assigneeId}, ${userId}, ${body.dueDate}, ${body.priority}, ${body.projectId ?? null}
      )
      RETURNING *`;

    const approvalStatus: KrLinkApprovalStatus =
      isManagerOrHr(role) || !body.requireLinkApproval ? "approved" : "pending";
    for (const krId of [...new Set(body.krIds)]) {
      await sql`
        INSERT INTO action_item_kr_links (company_id, action_item_id, kr_id, linked_by, approval_status, approved_by, approved_at)
        VALUES (
          ${companyId}, ${created.id}, ${krId}, ${userId}, ${approvalStatus},
          ${approvalStatus === "approved" ? userId : null},
          ${approvalStatus === "approved" ? new Date().toISOString() : null}
        )
        ON CONFLICT (action_item_id, kr_id) DO NOTHING`;
    }

    await writeAudit(sql, {
      companyId, actorId: userId, actorRole: role, entityType: "action_item", entityId: created.id,
      action: "CREATE", after: { ...created, krIds: body.krIds, approvalStatus },
    });
    return c.json({ action: created, linkApprovalStatus: approvalStatus }, 201);
  });

  // 4. Link or unlink a KR on an action item (enforces BR-07, Q10, BR-14, Q6)
  app.post("/api/v1/one-on-ones/actions/:id/links", zValidator("json", UpdateLinkBody), async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    const actionId = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const sql = getSql(c.env);

    const [item] = await sql`
      SELECT * FROM one_on_one_action_items WHERE id = ${actionId} AND company_id = ${companyId}`;
    if (!item) return c.json({ error: "Action item not found." }, 404);
    if (!isManagerOrHr(role) && Number(item.assignee_id) !== userId) {
      return c.json({ error: "Not authorized to modify links on this action item." }, 403);
    }

    if (body.action === "link") {
      const check = canLinkActionToKr({
        assigneeId: Number(item.assignee_id),
        krOwnerId: body.krOwnerId ?? Number(item.assignee_id),
        actionPeriodId: String(item.period_id),
        krPeriodId: body.krPeriodId ?? String(item.period_id),
        periodStatus: body.periodStatus,
        exceptionReason: body.exceptionReason,
      });
      if (!check.ok) return c.json({ error: check.message, code: check.code }, 400);

      const approvalStatus: KrLinkApprovalStatus =
        isManagerOrHr(role) || !body.requireApproval ? "approved" : "pending";
      const [link] = await sql`
        INSERT INTO action_item_kr_links (company_id, action_item_id, kr_id, linked_by, approval_status, approved_by, approved_at)
        VALUES (
          ${companyId}, ${actionId}, ${body.krId}, ${userId}, ${approvalStatus},
          ${approvalStatus === "approved" ? userId : null},
          ${approvalStatus === "approved" ? new Date().toISOString() : null}
        )
        ON CONFLICT (action_item_id, kr_id) DO UPDATE SET approval_status = EXCLUDED.approval_status
        RETURNING *`;
      await writeAudit(sql, {
        companyId, actorId: userId, actorRole: role, entityType: "kr_link", entityId: link.id,
        action: "LINK", after: link, reason: body.exceptionReason ?? null,
      });
      return c.json({ link }, 201);
    }

    if (body.periodStatus === "closed" && !(body.exceptionReason && body.exceptionReason.trim().length >= 5)) {
      return c.json({ error: "Cannot unlink in a closed period without an exception reason.", code: "PERIOD_CLOSED" }, 400);
    }
    const [removed] = await sql`
      DELETE FROM action_item_kr_links
      WHERE company_id = ${companyId} AND action_item_id = ${actionId} AND kr_id = ${body.krId}
      RETURNING *`;
    if (!removed) return c.json({ error: "KR link not found." }, 404);
    await writeAudit(sql, {
      companyId, actorId: userId, actorRole: role, entityType: "kr_link", entityId: removed.id,
      action: "UNLINK", before: removed, reason: body.exceptionReason ?? null,
    });
    return c.json({ unlinked: removed });
  });

  // 5. Manager/HR approves or rejects an employee-proposed KR link (FR-LK-06, Q6)
  app.post("/api/v1/one-on-ones/actions/:id/links/:linkId/decision", zValidator("json", LinkDecisionBody), async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    if (!isManagerOrHr(role)) {
      return c.json({ error: "Only managers or HR can approve proposed KR links." }, 403);
    }
    const actionId = Number(c.req.param("id"));
    const linkId = Number(c.req.param("linkId"));
    const body = c.req.valid("json");
    const sql = getSql(c.env);

    const nextStatus: KrLinkApprovalStatus = body.decision === "approve" ? "approved" : "rejected";
    const [updated] = await sql`
      UPDATE action_item_kr_links
      SET approval_status = ${nextStatus}, approved_by = ${userId}, approved_at = NOW()
      WHERE id = ${linkId} AND action_item_id = ${actionId} AND company_id = ${companyId}
      RETURNING *`;
    if (!updated) return c.json({ error: "KR link not found." }, 404);
    await writeAudit(sql, {
      companyId, actorId: userId, actorRole: role, entityType: "kr_link", entityId: linkId,
      action: body.decision === "approve" ? "APPROVE_LINK" : "REJECT_LINK", after: updated,
    });
    return c.json({ link: updated });
  });

  // 6. Update action item status (complete, reopen, in_progress, cancel with reason per BR-03)
  app.patch("/api/v1/one-on-ones/actions/:id/status", zValidator("json", UpdateStatusBody), async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    const actionId = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const sql = getSql(c.env);

    const [existing] = await sql`
      SELECT * FROM one_on_one_action_items WHERE id = ${actionId} AND company_id = ${companyId}`;
    if (!existing) return c.json({ error: "Action item not found." }, 404);
    if (!isManagerOrHr(role) && Number(existing.assignee_id) !== userId) {
      return c.json({ error: "Only the assignee or a manager can update this action item." }, 403);
    }
    if (body.status === "cancelled") {
      if (!isManagerOrHr(role)) {
        return c.json({ error: "Only managers or HR can cancel an action item." }, 403);
      }
      if (!body.reason || body.reason.trim().length < 5) {
        return c.json({ error: "Cancellation requires a reason (at least 5 characters)." }, 400);
      }
    }

    const [updated] = await sql`
      UPDATE one_on_one_action_items
      SET status = ${body.status},
          completed_at = ${body.status === "completed" ? new Date().toISOString() : null},
          completed_by = ${body.status === "completed" ? userId : null},
          cancelled_reason = ${body.status === "cancelled" ? body.reason!.trim() : null},
          updated_at = NOW()
      WHERE id = ${actionId} AND company_id = ${companyId}
      RETURNING *`;

    await writeAudit(sql, {
      companyId, actorId: userId, actorRole: role, entityType: "action_item", entityId: actionId,
      action: `STATUS_${body.status.toUpperCase()}`, before: existing, after: updated, reason: body.reason ?? null,
    });
    return c.json({ action: updated });
  });

  // 7. Reassign action item mid-period (FR-RC-01, BR-04: credit follows assignee at completion)
  app.post("/api/v1/one-on-ones/actions/:id/reassign", zValidator("json", ReassignBody), async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    if (!isManagerOrHr(role)) {
      return c.json({ error: "Only managers or HR can reassign action items." }, 403);
    }
    const actionId = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const sql = getSql(c.env);

    const [existing] = await sql`
      SELECT * FROM one_on_one_action_items WHERE id = ${actionId} AND company_id = ${companyId}`;
    if (!existing) return c.json({ error: "Action item not found." }, 404);

    const [updated] = await sql`
      UPDATE one_on_one_action_items
      SET assignee_id = ${body.toEmployeeId}, updated_at = NOW()
      WHERE id = ${actionId} AND company_id = ${companyId}
      RETURNING *`;
    await sql`
      DELETE FROM action_item_kr_links WHERE company_id = ${companyId} AND action_item_id = ${actionId}`;
    for (const krId of [...new Set(body.newKrIds)]) {
      await sql`
        INSERT INTO action_item_kr_links (company_id, action_item_id, kr_id, linked_by, approval_status, approved_by, approved_at)
        VALUES (${companyId}, ${actionId}, ${krId}, ${userId}, 'approved', ${userId}, NOW())
        ON CONFLICT (action_item_id, kr_id) DO NOTHING`;
    }
    await sql`
      INSERT INTO action_item_reassignments (
        company_id, action_item_id, from_employee_id, to_employee_id, reassigned_by, effective_date, reason
      ) VALUES (
        ${companyId}, ${actionId}, ${existing.assignee_id}, ${body.toEmployeeId}, ${userId},
        ${body.effectiveDate ?? new Date().toISOString().slice(0, 10)}, ${body.reason}
      )`;

    await writeAudit(sql, {
      companyId, actorId: userId, actorRole: role, entityType: "action_item", entityId: actionId,
      action: "REASSIGN", before: existing, after: { ...updated, newKrIds: body.newKrIds }, reason: body.reason,
    });
    return c.json({ action: updated });
  });

  // 8. Governance alerts: unlinked completed actions & overdue actions (BR-01, Q7: Admin + Manager)
  app.get("/api/v1/one-on-ones/governance-alerts", async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    if (!isManagerOrHr(role)) {
      return c.json({ error: "Governance alerts are restricted to managers and HR administrators." }, 403);
    }
    const sql = getSql(c.env);
    const hr = isHrRole(role);
    const unlinkedCompleted = hr
      ? await sql`
          SELECT a.* FROM one_on_one_action_items a
          WHERE a.company_id = ${companyId} AND a.status = 'completed'
            AND NOT EXISTS (
              SELECT 1 FROM action_item_kr_links l
              WHERE l.action_item_id = a.id AND l.approval_status = 'approved'
            )`
      : await sql`
          SELECT a.* FROM one_on_one_action_items a
          JOIN employees e ON e.id = a.assignee_id AND e.company_id = a.company_id
          WHERE a.company_id = ${companyId} AND a.status = 'completed' AND e.manager_id = ${userId}
            AND NOT EXISTS (
              SELECT 1 FROM action_item_kr_links l
              WHERE l.action_item_id = a.id AND l.approval_status = 'approved'
            )`;

    const todayIso = new Date().toISOString().slice(0, 10);
    const overdue = hr
      ? await sql`
          SELECT * FROM one_on_one_action_items
          WHERE company_id = ${companyId} AND status IN ('open', 'in_progress') AND due_date < ${todayIso}`
      : await sql`
          SELECT a.* FROM one_on_one_action_items a
          JOIN employees e ON e.id = a.assignee_id AND e.company_id = a.company_id
          WHERE a.company_id = ${companyId} AND a.status IN ('open', 'in_progress') AND a.due_date < ${todayIso}
            AND e.manager_id = ${userId}`;

    return c.json({ unlinkedCompleted, overdue });
  });

  // 9. Role-scoped audit trail (FR-CF-04)
  app.get("/api/v1/one-on-ones/audit", async (c) => {
    const { companyId, userId, role } = c.get("tenant");
    const sql = getSql(c.env);
    const rows = isHrRole(role)
      ? await sql`
          SELECT * FROM one_on_one_audit_events WHERE company_id = ${companyId} ORDER BY created_at DESC LIMIT 100`
      : await sql`
          SELECT * FROM one_on_one_audit_events
          WHERE company_id = ${companyId} AND actor_employee_id = ${userId}
          ORDER BY created_at DESC LIMIT 100`;
    return c.json({ results: rows });
  });

  return app;
}
