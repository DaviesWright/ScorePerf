import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import {
  computeProjectCompletion,
  isSyncStale,
  mapDeliverableCompletion,
  type AssignmentRole,
  type DeliverableStatus,
  type ProjectStatus,
} from "@hr-platform/shared";
import type { TenantContext } from "./auth";
import type { Env } from "./index";

function isHrRole(role: string): boolean {
  return role === "hr_admin" || role === "hr_director";
}

function isExecutiveRole(role: string): boolean {
  return isHrRole(role) || role === "executive" || role === "ceo" || role === "c_level";
}

const syncPayloadSchema = z.object({
  connectorName: z.string().min(1).max(64).default("jira"),
  simulateAuthFailure: z.boolean().optional(),
  projects: z
    .array(
      z.object({
        sourceRef: z.string().min(1).max(160),
        name: z.string().min(1).max(255),
        description: z.string().default(""),
        status: z.enum(["not_started", "on_track", "at_risk", "off_track", "complete"]).default("on_track"),
        ownerEmployeeId: z.number().int().positive().nullable().optional(),
        departmentId: z.number().int().positive().nullable().optional(),
        startDate: z.string().nullable().optional(),
        targetEndDate: z.string().nullable().optional(),
        deliverables: z
          .array(
            z.object({
              sourceRef: z.string().min(1).max(160),
              title: z.string().min(1).max(255),
              description: z.string().default(""),
              ownerEmployeeId: z.number().int().positive().nullable().optional(),
              dueDate: z.string().nullable().optional(),
              status: z.enum(["not_started", "in_progress", "done", "blocked", "cancelled"]).default("not_started"),
              completionPct: z.number().min(0).max(100).nullable().optional(),
              assignments: z
                .array(
                  z.object({
                    employeeId: z.number().int().positive(),
                    role: z.enum(["responsible", "contributor", "reviewer"]),
                  }),
                )
                .default([]),
            }),
          )
          .default([]),
        sprints: z
          .array(
            z.object({
              sourceRef: z.string().min(1).max(160),
              name: z.string().min(1).max(200),
              startDate: z.string().min(8),
              endDate: z.string().min(8),
              allocations: z
                .array(
                  z.object({
                    employeeId: z.number().int().positive(),
                    deliverableSourceRef: z.string().min(1).max(160),
                    allocationPct: z.number().min(0).max(100),
                  }),
                )
                .default([]),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});

const connectorConfigSchema = z.object({
  connectorName: z.string().min(1).max(64),
  syncIntervalHours: z.number().int().min(1).max(168),
  enabled: z.boolean(),
});

const goalLinkSchema = z.object({
  keyResultId: z.string().min(1).max(120),
  contributionWeight: z.number().min(0).max(100).nullable().optional(),
});

const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(255),
  description: z.string().trim().max(2000).default(""),
  status: z.enum(["not_started", "on_track", "at_risk", "off_track", "complete"]).default("on_track"),
  ownerEmployeeId: z.number().int().positive().nullable().optional(),
  departmentId: z.number().int().positive().nullable().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  targetEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export function createProjectDashboardRoutes(getSql: (env: Env) => any) {
  const app = new Hono<{ Bindings: Env; Variables: { tenant: TenantContext } }>();

  // ── 1. Executive / Portfolio Dashboard ───────────────────────────────────────
  app.get("/api/v1/pm/dashboard", async (c) => {
    const tenant = c.get("tenant");
    const sql = getSql(c.env);
    const isHr = isHrRole(tenant.role);
    const canViewAll = isExecutiveRole(tenant.role);

    const departmentId = c.req.query("departmentId") ? Number(c.req.query("departmentId")) : null;
    const ownerId = c.req.query("ownerId") ? Number(c.req.query("ownerId")) : null;
    const statusFilter = c.req.query("status") || null;
    const fromDate = c.req.query("fromDate") || null;
    const toDate = c.req.query("toDate") || null;

    const projectRows: Record<string, any>[] = await sql`
      SELECT p.id, p.name, p.description, p.status, p.owner_employee_id, p.department_id,
             p.source_system, p.source_ref, p.start_date, p.target_end_date, p.last_synced_at, p.is_archived,
             e.first_name AS owner_first_name, e.last_name AS owner_last_name,
             d.name AS department_name
      FROM projects p
      LEFT JOIN employees e ON e.id = p.owner_employee_id
      LEFT JOIN departments d ON d.id = p.department_id
      WHERE p.company_id = ${tenant.companyId} AND COALESCE(p.is_archived, FALSE) = FALSE
      ORDER BY p.id DESC
    `;

    const deliverableRows = await sql`
      SELECT d.id, d.project_id, d.title, d.status, d.completion_pct, d.due_date, d.owner_employee_id, d.is_archived
      FROM project_deliverables d
      WHERE d.company_id = ${tenant.companyId} AND d.is_archived = FALSE
    `;

    const assignmentRows = await sql`
      SELECT da.deliverable_id, da.employee_id, da.role
      FROM deliverable_assignments da
      WHERE da.company_id = ${tenant.companyId}
    `;

    const linkRows = await sql`
      SELECT dgl.deliverable_id, dgl.key_result_id
      FROM deliverable_goal_links dgl
      WHERE dgl.company_id = ${tenant.companyId}
    `;

    const connectorRows = await sql`
      SELECT connector_name, sync_interval_hours, enabled, last_sync_at, last_sync_status, last_error
      FROM project_connector_configs
      WHERE company_id = ${tenant.companyId}
      LIMIT 1
    `;

    const assignedProjectIds = new Set<number>();
    const deliverablesByProject = new Map<number, Record<string, unknown>[]>();
    const projectIdByDeliverable = new Map<number, number>();

    for (const deliv of deliverableRows) {
      const pid = Number(deliv.project_id);
      const did = Number(deliv.id);
      projectIdByDeliverable.set(did, pid);
      const arr = deliverablesByProject.get(pid) ?? [];
      arr.push(deliv);
      deliverablesByProject.set(pid, arr);
      if (Number(deliv.owner_employee_id) === tenant.userId) {
        assignedProjectIds.add(pid);
      }
    }

    for (const asg of assignmentRows) {
      if (Number(asg.employee_id) === tenant.userId) {
        const pid = projectIdByDeliverable.get(Number(asg.deliverable_id));
        if (pid) assignedProjectIds.add(pid);
      }
    }

    const krIdsByProject = new Map<number, Set<string>>();
    for (const l of linkRows) {
      const pid = projectIdByDeliverable.get(Number(l.deliverable_id));
      if (!pid) continue;
      const set = krIdsByProject.get(pid) ?? new Set<string>();
      set.add(String(l.key_result_id));
      krIdsByProject.set(pid, set);
    }

    const todayIso = new Date().toISOString().slice(0, 10);

    const visibleProjects = projectRows.filter((p) => {
      const pid = Number(p.id);
      if (!canViewAll) {
        if (tenant.role === "line_manager") {
          const isOwner = Number(p.owner_employee_id) === tenant.userId;
          const isAssigned = assignedProjectIds.has(pid);
          if (!isOwner && !isAssigned) return false;
        } else {
          // Employees only see projects they own or are assigned to via a deliverable (§7, AC #7)
          if (Number(p.owner_employee_id) !== tenant.userId && !assignedProjectIds.has(pid)) {
            return false;
          }
        }
      }
      if (departmentId && Number(p.department_id) !== departmentId) return false;
      if (ownerId && Number(p.owner_employee_id) !== ownerId) return false;
      if (statusFilter && String(p.status).toLowerCase() !== statusFilter.toLowerCase()) return false;
      if (fromDate && p.target_end_date && String(p.target_end_date).slice(0, 10) < fromDate) return false;
      if (toDate && p.target_end_date && String(p.target_end_date).slice(0, 10) > toDate) return false;
      return true;
    });

    const byStatus: Record<string, number> = {
      not_started: 0,
      on_track: 0,
      at_risk: 0,
      off_track: 0,
      complete: 0,
    };

    let totalOverdue = 0;
    const completionSamples: number[] = [];

    const projects = visibleProjects.map((p) => {
      const pid = Number(p.id);
      const delivs = deliverablesByProject.get(pid) ?? [];
      const completionPct = computeProjectCompletion(
        delivs.map((d) => ({
          status: String(d.status) as DeliverableStatus,
          completionPct: Number(d.completion_pct ?? 0),
          isArchived: Boolean(d.is_archived),
        })),
      );
      if (completionPct !== null) completionSamples.push(completionPct);

      const normalizedStatus = String(p.status || "on_track").toLowerCase();
      if (normalizedStatus in byStatus) byStatus[normalizedStatus] += 1;

      const activeDelivs = delivs.filter((d) => String(d.status) !== "cancelled");
      const doneDelivs = activeDelivs.filter((d) => String(d.status) === "done").length;
      const overdueDelivs = activeDelivs.filter(
        (d) => String(d.status) !== "done" && d.due_date && String(d.due_date).slice(0, 10) < todayIso,
      );
      totalOverdue += overdueDelivs.length;

      const upcoming = activeDelivs
        .filter((d) => String(d.status) !== "done" && d.due_date)
        .sort((a, b) => String(a.due_date).localeCompare(String(b.due_date)))[0];

      return {
        id: pid,
        name: String(p.name),
        description: String(p.description ?? ""),
        status: normalizedStatus as ProjectStatus,
        ownerEmployeeId: p.owner_employee_id ? Number(p.owner_employee_id) : null,
        ownerName: p.owner_first_name ? `${p.owner_first_name} ${p.owner_last_name}` : "Unassigned",
        departmentId: p.department_id ? Number(p.department_id) : null,
        departmentName: p.department_name ? String(p.department_name) : "Unassigned",
        sourceSystem: p.source_system ? String(p.source_system) : null,
        sourceRef: p.source_ref ? String(p.source_ref) : null,
        startDate: p.start_date ? String(p.start_date).slice(0, 10) : null,
        targetEndDate: p.target_end_date ? String(p.target_end_date).slice(0, 10) : null,
        lastSyncedAt: p.last_synced_at ? String(p.last_synced_at) : null,
        completionPct,
        totalDeliverables: activeDelivs.length,
        doneDeliverables: doneDelivs,
        overdueDeliverables: overdueDelivs.length,
        nextDueDeliverable: upcoming
          ? { id: Number(upcoming.id), title: String(upcoming.title), dueDate: String(upcoming.due_date).slice(0, 10) }
          : null,
        linkedKrCount: krIdsByProject.get(pid)?.size ?? 0,
      };
    });

    const overallCompletionPct =
      completionSamples.length === 0
        ? null
        : Math.round(completionSamples.reduce((a, b) => a + b, 0) / completionSamples.length);

    const cfg = connectorRows[0];
    const lastSyncAt = cfg?.last_sync_at ? String(cfg.last_sync_at) : null;
    const intervalHours = cfg?.sync_interval_hours ? Number(cfg.sync_interval_hours) : 6;
    const lastSyncStatus = cfg?.last_sync_status ? String(cfg.last_sync_status) : "never";

    const canCreateProject = isExecutiveRole(tenant.role) || tenant.role === "line_manager";
    const metaDepartments: Record<string, any>[] = canCreateProject
      ? await sql`SELECT id, name FROM departments WHERE company_id = ${tenant.companyId} ORDER BY name ASC`
      : [];
    const metaEmployees: Record<string, any>[] = canCreateProject
      ? await sql`SELECT id, first_name, last_name FROM employees WHERE company_id = ${tenant.companyId} AND is_active = TRUE ORDER BY first_name ASC, last_name ASC`
      : [];

    return c.json({
      summary: {
        totalProjects: projects.length,
        byStatus,
        overallCompletionPct,
        overdueDeliverables: totalOverdue,
      },
      projects,
      meta: {
        departments: metaDepartments.map((d) => ({ id: Number(d.id), name: String(d.name) })),
        employees: metaEmployees.map((e) => ({ id: Number(e.id), name: `${e.first_name} ${e.last_name}` })),
      },
      connector: {
        connectorName: cfg?.connector_name ? String(cfg.connector_name) : "jira",
        syncIntervalHours: intervalHours,
        enabled: cfg ? Boolean(cfg.enabled) : true,
        lastSyncAt,
        lastSyncStatus,
        // §9: Connector authentication failure notifies HR Admin only
        lastError: isHr && cfg?.last_error ? String(cfg.last_error) : null,
        isStale: lastSyncStatus === "failed" || lastSyncStatus === "auth_failed" || isSyncStale(lastSyncAt, intervalHours),
      },
      permissions: {
        canViewAll,
        canCreateProject,
        canManageLinks: isHr,
        canManageConnector: isHr,
      },
    });
  });

  // ── 1b. In-App Project Creation (HR / Executive / Line Manager) ──────────────
  app.post("/api/v1/pm/projects", zValidator("json", createProjectSchema), async (c) => {
    const tenant = c.get("tenant");
    if (!isExecutiveRole(tenant.role) && tenant.role !== "line_manager") {
      return c.json({ error: "Only managers, executives, or HR can create projects." }, 403);
    }
    const body = c.req.valid("json");
    const sql = getSql(c.env);
    const ownerId = body.ownerEmployeeId ?? tenant.userId;

    const inserted: Record<string, any>[] = await sql`
      INSERT INTO projects (
        company_id, name, description, status, owner_employee_id, department_id,
        source_system, source_ref, start_date, target_end_date, is_archived
      )
      VALUES (
        ${tenant.companyId}, ${body.name}, ${body.description}, ${body.status},
        ${ownerId}, ${body.departmentId ?? null},
        'scoreview', ${"LOCAL-" + Date.now()}, ${body.startDate ?? null}, ${body.targetEndDate ?? null}, FALSE
      )
      RETURNING id, name, description, status, owner_employee_id, department_id, source_system, source_ref, start_date, target_end_date
    `;
    return c.json({ project: inserted[0] }, 201);
  });

  // ── 2. Project Detail (Deliverables + Sprints + Allocations + Sync Time) ─────
  app.get("/api/v1/pm/projects/:id", async (c) => {
    const tenant = c.get("tenant");
    const projectId = Number(c.req.param("id"));
    if (!Number.isFinite(projectId)) return c.json({ error: "Invalid project id" }, 400);

    const sql = getSql(c.env);
    const rows = await sql`
      SELECT p.*, e.first_name AS owner_first_name, e.last_name AS owner_last_name, d.name AS department_name
      FROM projects p
      LEFT JOIN employees e ON e.id = p.owner_employee_id
      LEFT JOIN departments d ON d.id = p.department_id
      WHERE p.id = ${projectId} AND p.company_id = ${tenant.companyId} AND COALESCE(p.is_archived, FALSE) = FALSE
      LIMIT 1
    `;
    const project = rows[0];
    if (!project) return c.json({ error: "Project not found" }, 404);

    const deliverables: Record<string, any>[] = await sql`
      SELECT d.*, e.first_name AS owner_first_name, e.last_name AS owner_last_name
      FROM project_deliverables d
      LEFT JOIN employees e ON e.id = d.owner_employee_id
      WHERE d.project_id = ${projectId} AND d.company_id = ${tenant.companyId} AND d.is_archived = FALSE
      ORDER BY d.due_date ASC NULLS LAST, d.id ASC
    `;

    const assignments: Record<string, any>[] = await sql`
      SELECT da.deliverable_id, da.employee_id, da.role, e.first_name, e.last_name
      FROM deliverable_assignments da
      JOIN employees e ON e.id = da.employee_id
      JOIN project_deliverables d ON d.id = da.deliverable_id
      WHERE d.project_id = ${projectId} AND da.company_id = ${tenant.companyId}
    `;

    const canViewAll = isExecutiveRole(tenant.role);
    const isOwner = Number(project.owner_employee_id) === tenant.userId;
    const isAssigned =
      deliverables.some((d) => Number(d.owner_employee_id) === tenant.userId) ||
      assignments.some((a) => Number(a.employee_id) === tenant.userId);

    if (!canViewAll && !isOwner && !isAssigned) {
      return c.json({ error: "You do not have access to this project." }, 403);
    }

    const links = await sql`
      SELECT dgl.id, dgl.deliverable_id, dgl.key_result_id, dgl.contribution_weight
      FROM deliverable_goal_links dgl
      JOIN project_deliverables d ON d.id = dgl.deliverable_id
      WHERE d.project_id = ${projectId} AND dgl.company_id = ${tenant.companyId}
    `;

    const sprints: Record<string, any>[] = await sql`
      SELECT id, name, start_date, end_date, source_ref, last_synced_at
      FROM project_sprints
      WHERE project_id = ${projectId} AND company_id = ${tenant.companyId} AND is_archived = FALSE
      ORDER BY start_date ASC, id ASC
    `;

    const allocations: Record<string, any>[] = await sql`
      SELECT sa.sprint_id, sa.employee_id, sa.deliverable_id, sa.allocation_pct,
             e.first_name, e.last_name, d.title AS deliverable_title
      FROM sprint_allocations sa
      JOIN project_sprints s ON s.id = sa.sprint_id
      JOIN employees e ON e.id = sa.employee_id
      JOIN project_deliverables d ON d.id = sa.deliverable_id
      WHERE s.project_id = ${projectId} AND sa.company_id = ${tenant.companyId}
    `;

    const assigneesByDeliv = new Map<number, { employeeId: number; employeeName: string; role: AssignmentRole }[]>();
    for (const a of assignments) {
      const did = Number(a.deliverable_id);
      const list = assigneesByDeliv.get(did) ?? [];
      list.push({
        employeeId: Number(a.employee_id),
        employeeName: `${a.first_name} ${a.last_name}`,
        role: String(a.role) as AssignmentRole,
      });
      assigneesByDeliv.set(did, list);
    }

    const linksByDeliv = new Map<number, { linkId: number; keyResultId: string; contributionWeight: number | null }[]>();
    for (const l of links) {
      const did = Number(l.deliverable_id);
      const list = linksByDeliv.get(did) ?? [];
      list.push({
        linkId: Number(l.id),
        keyResultId: String(l.key_result_id),
        contributionWeight: l.contribution_weight !== null ? Number(l.contribution_weight) : null,
      });
      linksByDeliv.set(did, list);
    }

    const allocsBySprint = new Map<number, Record<string, unknown>[]>();
    for (const al of allocations) {
      const sid = Number(al.sprint_id);
      const list = allocsBySprint.get(sid) ?? [];
      list.push({
        employeeId: Number(al.employee_id),
        employeeName: `${al.first_name} ${al.last_name}`,
        deliverableId: Number(al.deliverable_id),
        deliverableTitle: String(al.deliverable_title),
        allocationPct: Number(al.allocation_pct),
      });
      allocsBySprint.set(sid, list);
    }

    const completionPct = computeProjectCompletion(
      deliverables.map((d) => ({
        status: String(d.status) as DeliverableStatus,
        completionPct: Number(d.completion_pct ?? 0),
        isArchived: Boolean(d.is_archived),
      })),
    );

    return c.json({
      project: {
        id: Number(project.id),
        name: String(project.name),
        description: String(project.description ?? ""),
        status: String(project.status),
        ownerEmployeeId: project.owner_employee_id ? Number(project.owner_employee_id) : null,
        ownerName: project.owner_first_name ? `${project.owner_first_name} ${project.owner_last_name}` : "Unassigned",
        departmentName: project.department_name ? String(project.department_name) : "Unassigned",
        sourceSystem: project.source_system ? String(project.source_system) : null,
        sourceRef: project.source_ref ? String(project.source_ref) : null,
        lastSyncedAt: project.last_synced_at ? String(project.last_synced_at) : null,
        completionPct,
      },
      deliverables: deliverables.map((d) => ({
        id: Number(d.id),
        title: String(d.title),
        description: String(d.description ?? ""),
        ownerEmployeeId: d.owner_employee_id ? Number(d.owner_employee_id) : null,
        ownerName: d.owner_first_name ? `${d.owner_first_name} ${d.last_name}` : "Unassigned",
        dueDate: d.due_date ? String(d.due_date).slice(0, 10) : null,
        status: String(d.status) as DeliverableStatus,
        completionPct: Number(d.completion_pct ?? 0),
        assignees: assigneesByDeliv.get(Number(d.id)) ?? [],
        linkedKrs: linksByDeliv.get(Number(d.id)) ?? [],
      })),
      sprints: sprints.map((s) => ({
        id: Number(s.id),
        name: String(s.name),
        startDate: String(s.start_date).slice(0, 10),
        endDate: String(s.end_date).slice(0, 10),
        allocations: allocsBySprint.get(Number(s.id)) ?? [],
      })),
    });
  });

  // ── 3. Individual View (My Work) ─────────────────────────────────────────────
  app.get("/api/v1/pm/my-work", async (c) => {
    const tenant = c.get("tenant");
    const sql = getSql(c.env);

    const deliverables: Record<string, any>[] = await sql`
      SELECT d.id, d.project_id, p.name AS project_name, d.title, d.due_date, d.status, d.completion_pct, da.role
      FROM deliverable_assignments da
      JOIN project_deliverables d ON d.id = da.deliverable_id
      JOIN projects p ON p.id = d.project_id
      WHERE da.company_id = ${tenant.companyId}
        AND da.employee_id = ${tenant.userId}
        AND da.role IN ('responsible', 'contributor')
        AND d.is_archived = FALSE
        AND COALESCE(p.is_archived, FALSE) = FALSE
      ORDER BY d.due_date ASC NULLS LAST
    `;

    const allocations: Record<string, any>[] = await sql`
      SELECT sa.sprint_id, s.name AS sprint_name, s.start_date, s.end_date,
             sa.deliverable_id, d.title AS deliverable_title, sa.allocation_pct
      FROM sprint_allocations sa
      JOIN project_sprints s ON s.id = sa.sprint_id
      JOIN project_deliverables d ON d.id = sa.deliverable_id
      WHERE sa.company_id = ${tenant.companyId}
        AND sa.employee_id = ${tenant.userId}
        AND s.is_archived = FALSE
        AND s.end_date >= CURRENT_DATE - INTERVAL '14 days'
      ORDER BY s.start_date ASC
    `;

    const links = await sql`
      SELECT dgl.deliverable_id, dgl.key_result_id, dgl.contribution_weight
      FROM deliverable_goal_links dgl
      WHERE dgl.company_id = ${tenant.companyId}
    `;

    const linksByDeliv = new Map<number, { keyResultId: string; contributionWeight: number | null }[]>();
    for (const l of links) {
      const did = Number(l.deliverable_id);
      const list = linksByDeliv.get(did) ?? [];
      list.push({
        keyResultId: String(l.key_result_id),
        contributionWeight: l.contribution_weight !== null ? Number(l.contribution_weight) : null,
      });
      linksByDeliv.set(did, list);
    }

    return c.json({
      deliverables: deliverables.map((d) => ({
        id: Number(d.id),
        projectId: Number(d.project_id),
        projectName: String(d.project_name),
        title: String(d.title),
        dueDate: d.due_date ? String(d.due_date).slice(0, 10) : null,
        status: String(d.status),
        completionPct: Number(d.completion_pct ?? 0),
        role: String(d.role),
        linkedKrs: linksByDeliv.get(Number(d.id)) ?? [],
      })),
      sprintAllocations: allocations.map((a) => ({
        sprintId: Number(a.sprint_id),
        sprintName: String(a.sprint_name),
        startDate: String(a.start_date).slice(0, 10),
        endDate: String(a.end_date).slice(0, 10),
        deliverableId: Number(a.deliverable_id),
        deliverableTitle: String(a.deliverable_title),
        allocationPct: Number(a.allocation_pct),
      })),
    });
  });

  // ── 4. Goal Links (HR Admin only; preserved across syncs) ────────────────────
  app.post("/api/v1/pm/deliverables/:id/goal-links", zValidator("json", goalLinkSchema), async (c) => {
    const tenant = c.get("tenant");
    if (!isHrRole(tenant.role)) return c.json({ error: "Only HR Admin can manage project-to-goal links." }, 403);
    const deliverableId = Number(c.req.param("id"));
    const body = c.req.valid("json");
    const sql = getSql(c.env);

    const existingForKr: Record<string, any>[] = await sql`
      SELECT deliverable_id, contribution_weight
      FROM deliverable_goal_links
      WHERE company_id = ${tenant.companyId} AND key_result_id = ${body.keyResultId} AND deliverable_id != ${deliverableId}
    `;
    const otherWeight = existingForKr.reduce((acc, r) => acc + Number(r.contribution_weight ?? 0), 0);
    const proposedWeight = body.contributionWeight ?? 0;
    if (body.contributionWeight !== null && body.contributionWeight !== undefined && otherWeight + proposedWeight > 100.01) {
      return c.json({ error: `Contribution weights for KR ${body.keyResultId} cannot exceed 100% (currently ${otherWeight}%).` }, 400);
    }

    const inserted = await sql`
      INSERT INTO deliverable_goal_links (company_id, deliverable_id, key_result_id, contribution_weight, linked_by)
      VALUES (${tenant.companyId}, ${deliverableId}, ${body.keyResultId}, ${body.contributionWeight ?? null}, ${tenant.userId})
      ON CONFLICT (deliverable_id, key_result_id)
      DO UPDATE SET contribution_weight = EXCLUDED.contribution_weight, linked_by = EXCLUDED.linked_by
      RETURNING id, deliverable_id, key_result_id, contribution_weight
    `;

    const totalWeight = otherWeight + proposedWeight;
    return c.json({ link: inserted[0], totalWeight, weightsComplete: Math.abs(totalWeight - 100) <= 0.01 }, 201);
  });

  app.delete("/api/v1/pm/goal-links/:linkId", async (c) => {
    const tenant = c.get("tenant");
    if (!isHrRole(tenant.role)) return c.json({ error: "Only HR Admin can manage project-to-goal links." }, 403);
    const linkId = Number(c.req.param("linkId"));
    const sql = getSql(c.env);
    await sql`DELETE FROM deliverable_goal_links WHERE id = ${linkId} AND company_id = ${tenant.companyId}`;
    return c.json({ ok: true });
  });

  // ── 5. Connector Config & Manual Sync (HR Admin only) ────────────────────────
  app.get("/api/v1/pm/connector", async (c) => {
    const tenant = c.get("tenant");
    if (!isHrRole(tenant.role)) return c.json({ error: "Only HR Admin can view connector configuration." }, 403);
    const sql = getSql(c.env);
    const rows = await sql`SELECT * FROM project_connector_configs WHERE company_id = ${tenant.companyId} LIMIT 1`;
    const runs = await sql`
      SELECT id, connector_name, triggered_by, status, projects_synced, deliverables_synced, archived_count, error_message, started_at, finished_at
      FROM project_sync_runs WHERE company_id = ${tenant.companyId} ORDER BY started_at DESC LIMIT 10
    `;
    return c.json({ config: rows[0] ?? null, runs });
  });

  app.put("/api/v1/pm/connector", zValidator("json", connectorConfigSchema), async (c) => {
    const tenant = c.get("tenant");
    if (!isHrRole(tenant.role)) return c.json({ error: "Only HR Admin can configure the connector." }, 403);
    const body = c.req.valid("json");
    const sql = getSql(c.env);
    const rows = await sql`
      INSERT INTO project_connector_configs (company_id, connector_name, sync_interval_hours, enabled)
      VALUES (${tenant.companyId}, ${body.connectorName}, ${body.syncIntervalHours}, ${body.enabled})
      ON CONFLICT (company_id)
      DO UPDATE SET connector_name = EXCLUDED.connector_name, sync_interval_hours = EXCLUDED.sync_interval_hours,
                    enabled = EXCLUDED.enabled, updated_at = NOW()
      RETURNING *
    `;
    return c.json({ config: rows[0] });
  });

  app.post("/api/v1/pm/sync", zValidator("json", syncPayloadSchema), async (c) => {
    const tenant = c.get("tenant");
    if (!isHrRole(tenant.role)) return c.json({ error: "Only HR Admin can trigger project sync." }, 403);
    const body = c.req.valid("json");
    const sql = getSql(c.env);

    if (body.simulateAuthFailure) {
      const msg = `${body.connectorName} authentication failed at ${new Date().toISOString()}. Verify API token.`;
      await sql`
        INSERT INTO project_connector_configs (company_id, connector_name, last_sync_status, last_error)
        VALUES (${tenant.companyId}, ${body.connectorName}, 'auth_failed', ${msg})
        ON CONFLICT (company_id) DO UPDATE SET last_sync_status = 'auth_failed', last_error = ${msg}, updated_at = NOW()
      `;
      await sql`
        INSERT INTO project_sync_runs (company_id, connector_name, triggered_by, actor_employee_id, status, error_message)
        VALUES (${tenant.companyId}, ${body.connectorName}, 'manual', ${tenant.userId}, 'auth_failed', ${msg})
      `;
      return c.json({ error: msg, status: "auth_failed" }, 502);
    }

    let projectsSynced = 0;
    let deliverablesSynced = 0;
    let archivedCount = 0;
    const seenProjectRefs: string[] = [];

    for (const p of body.projects) {
      seenProjectRefs.push(p.sourceRef);
      const projRows = await sql`
        INSERT INTO projects (company_id, name, description, status, owner_employee_id, department_id, source_system, source_ref, start_date, target_end_date, last_synced_at, is_archived)
        VALUES (${tenant.companyId}, ${p.name}, ${p.description}, ${p.status}, ${p.ownerEmployeeId ?? null}, ${p.departmentId ?? null}, ${body.connectorName}, ${p.sourceRef}, ${p.startDate ?? null}, ${p.targetEndDate ?? null}, NOW(), FALSE)
        ON CONFLICT (company_id, source_system, source_ref) WHERE source_system IS NOT NULL AND source_ref IS NOT NULL
        DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, status = EXCLUDED.status,
                      owner_employee_id = EXCLUDED.owner_employee_id, department_id = EXCLUDED.department_id,
                      start_date = EXCLUDED.start_date, target_end_date = EXCLUDED.target_end_date,
                      last_synced_at = NOW(), is_archived = FALSE
        RETURNING id
      `;
      const projectId = Number(projRows[0].id);
      projectsSynced += 1;

      const delivIdByRef = new Map<string, number>();
      const seenDelivRefs: string[] = [];

      for (const d of p.deliverables) {
        seenDelivRefs.push(d.sourceRef);
        const existingDeliv = await sql`
          SELECT id, completion_pct FROM project_deliverables
          WHERE company_id = ${tenant.companyId} AND project_id = ${projectId} AND source_ref = ${d.sourceRef}
          LIMIT 1
        `;
        const prevPct = existingDeliv[0] ? Number(existingDeliv[0].completion_pct) : null;
        const nextPct = mapDeliverableCompletion(d.status as DeliverableStatus, d.completionPct, prevPct);

        const dRows = await sql`
          INSERT INTO project_deliverables (company_id, project_id, title, description, owner_employee_id, due_date, status, completion_pct, source_ref, last_synced_at, is_archived)
          VALUES (${tenant.companyId}, ${projectId}, ${d.title}, ${d.description}, ${d.ownerEmployeeId ?? null}, ${d.dueDate ?? null}, ${d.status}, ${nextPct}, ${d.sourceRef}, NOW(), FALSE)
          ON CONFLICT (company_id, project_id, source_ref) WHERE source_ref IS NOT NULL
          DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, owner_employee_id = EXCLUDED.owner_employee_id,
                        due_date = EXCLUDED.due_date, status = EXCLUDED.status, completion_pct = EXCLUDED.completion_pct,
                        last_synced_at = NOW(), is_archived = FALSE, updated_at = NOW()
          RETURNING id
        `;
        const deliverableId = Number(dRows[0].id);
        delivIdByRef.set(d.sourceRef, deliverableId);
        deliverablesSynced += 1;

        await sql`DELETE FROM deliverable_assignments WHERE deliverable_id = ${deliverableId} AND company_id = ${tenant.companyId}`;
        for (const asg of d.assignments) {
          await sql`
            INSERT INTO deliverable_assignments (company_id, deliverable_id, employee_id, role)
            VALUES (${tenant.companyId}, ${deliverableId}, ${asg.employeeId}, ${asg.role})
            ON CONFLICT (deliverable_id, employee_id, role) DO NOTHING
          `;
        }
      }

      if (seenDelivRefs.length > 0) {
        const archivedDelivs = await sql`
          UPDATE project_deliverables SET is_archived = TRUE, updated_at = NOW()
          WHERE company_id = ${tenant.companyId} AND project_id = ${projectId}
            AND source_ref IS NOT NULL AND NOT (source_ref = ANY(${seenDelivRefs}))
            AND is_archived = FALSE
          RETURNING id
        `;
        archivedCount += archivedDelivs.length;
      }

      for (const s of p.sprints) {
        const sRows = await sql`
          INSERT INTO project_sprints (company_id, project_id, name, start_date, end_date, source_ref, last_synced_at, is_archived)
          VALUES (${tenant.companyId}, ${projectId}, ${s.name}, ${s.startDate}, ${s.endDate}, ${s.sourceRef}, NOW(), FALSE)
          ON CONFLICT (company_id, project_id, source_ref) WHERE source_ref IS NOT NULL
          DO UPDATE SET name = EXCLUDED.name, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date,
                        last_synced_at = NOW(), is_archived = FALSE
          RETURNING id
        `;
        const sprintId = Number(sRows[0].id);
        await sql`DELETE FROM sprint_allocations WHERE sprint_id = ${sprintId} AND company_id = ${tenant.companyId}`;
        for (const al of s.allocations) {
          const did = delivIdByRef.get(al.deliverableSourceRef);
          if (!did) continue;
          await sql`
            INSERT INTO sprint_allocations (company_id, sprint_id, employee_id, deliverable_id, allocation_pct)
            VALUES (${tenant.companyId}, ${sprintId}, ${al.employeeId}, ${did}, ${al.allocationPct})
            ON CONFLICT (sprint_id, employee_id, deliverable_id) DO UPDATE SET allocation_pct = EXCLUDED.allocation_pct
          `;
        }
      }
    }

    if (seenProjectRefs.length > 0) {
      const archivedProjs = await sql`
        UPDATE projects SET is_archived = TRUE
        WHERE company_id = ${tenant.companyId} AND source_system = ${body.connectorName}
          AND source_ref IS NOT NULL AND NOT (source_ref = ANY(${seenProjectRefs}))
          AND COALESCE(is_archived, FALSE) = FALSE
        RETURNING id
      `;
      archivedCount += archivedProjs.length;
    }

    await sql`
      INSERT INTO project_connector_configs (company_id, connector_name, last_sync_at, last_sync_status, last_error)
      VALUES (${tenant.companyId}, ${body.connectorName}, NOW(), 'ok', NULL)
      ON CONFLICT (company_id) DO UPDATE SET connector_name = EXCLUDED.connector_name, last_sync_at = NOW(),
                    last_sync_status = 'ok', last_error = NULL, updated_at = NOW()
    `;
    await sql`
      INSERT INTO project_sync_runs (company_id, connector_name, triggered_by, actor_employee_id, status, projects_synced, deliverables_synced, archived_count)
      VALUES (${tenant.companyId}, ${body.connectorName}, 'manual', ${tenant.userId}, 'ok', ${projectsSynced}, ${deliverablesSynced}, ${archivedCount})
    `;

    return c.json({ status: "ok", projectsSynced, deliverablesSynced, archivedCount });
  });

  return app;
}
