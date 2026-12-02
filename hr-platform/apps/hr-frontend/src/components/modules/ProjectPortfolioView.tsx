"use client";

import React, { useEffect, useMemo, useState } from "react";
import { computeProjectCompletion, type DeliverableStatus, type ProjectStatus } from "@hr-platform/shared";
import { useRealSession } from "../../lib/sessionMode";
import { call } from "./assetApi";
import { colors, typography, radii, shadows, space } from "../../design-system/tokens";
import { Badge } from "../../design-system/Badge";
import { Button } from "../../design-system/Button";
import { Icons } from "../../design-system/Icons";
import { DataTable, type Column } from "../../design-system/DataTable";
import { MetricCard } from "../../design-system/MetricCard";
import { ProjectsMiniDashboard } from "./ProjectsMiniDashboard";

export interface ProjectRecord {
  id: number;
  name: string;
  description: string;
  status: string;
}

type PmTabKey = "executive" | "detail" | "my_work" | "connector";

interface DashboardProject {
  id: number;
  name: string;
  description: string;
  status: ProjectStatus;
  ownerEmployeeId: number | null;
  ownerName: string;
  departmentId: number | null;
  departmentName: string;
  sourceSystem: string | null;
  sourceRef: string | null;
  startDate: string | null;
  targetEndDate: string | null;
  lastSyncedAt: string | null;
  completionPct: number | null;
  totalDeliverables: number;
  doneDeliverables: number;
  overdueDeliverables: number;
  nextDueDeliverable: { id: number; title: string; dueDate: string } | null;
  linkedKrCount: number;
}

interface DeliverableDetail {
  id: number;
  title: string;
  description: string;
  ownerEmployeeId: number | null;
  ownerName: string;
  dueDate: string | null;
  status: DeliverableStatus;
  completionPct: number;
  assignees: { employeeId: number; employeeName: string; role: string }[];
  linkedKrs: { linkId: number; keyResultId: string; contributionWeight: number | null }[];
}

interface SprintDetail {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  allocations: {
    employeeId: number;
    employeeName: string;
    deliverableId: number;
    deliverableTitle: string;
    allocationPct: number;
  }[];
}

interface MyWorkDeliverable {
  id: number;
  projectId: number;
  projectName: string;
  title: string;
  dueDate: string | null;
  status: string;
  completionPct: number;
  role: string;
  linkedKrs: { keyResultId: string; contributionWeight: number | null }[];
}

interface MyWorkAllocation {
  sprintId: number;
  sprintName: string;
  startDate: string;
  endDate: string;
  deliverableId: number;
  deliverableTitle: string;
  allocationPct: number;
}

interface ConnectorState {
  connectorName: string;
  syncIntervalHours: number;
  enabled: boolean;
  lastSyncAt: string | null;
  lastSyncStatus: string;
  lastError: string | null;
  isStale: boolean;
}

interface ProjectPortfolioViewProps {
  initialProjects: ProjectRecord[];
}

function formatStatusLabel(status: string): string {
  return status
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function projectStatusVariant(status: string): "success" | "warning" | "error" | "info" | "neutral" {
  const s = status.toLowerCase();
  if (s === "complete" || s === "completed") return "success";
  if (s === "on_track" || s === "active") return "info";
  if (s === "at_risk") return "warning";
  if (s === "off_track") return "error";
  return "neutral";
}

function deliverableStatusVariant(status: string): "success" | "warning" | "error" | "info" | "neutral" {
  if (status === "done") return "success";
  if (status === "in_progress") return "info";
  if (status === "blocked") return "error";
  if (status === "cancelled") return "neutral";
  return "warning";
}

function buildDemoDashboard(initialProjects: ProjectRecord[]): {
  projects: DashboardProject[];
  detailsByProject: Record<number, { deliverables: DeliverableDetail[]; sprints: SprintDetail[] }>;
  myDeliverables: MyWorkDeliverable[];
  myAllocations: MyWorkAllocation[];
} {
  const detailsByProject: Record<number, { deliverables: DeliverableDetail[]; sprints: SprintDetail[] }> = {};
  const projects: DashboardProject[] = initialProjects.map((p, idx) => {
    const delivs: DeliverableDetail[] =
      idx === 2
        ? []
        : [
            {
              id: p.id * 100 + 1,
              title: "Architecture & Integration Spec",
              description: "Baseline external connector contract and data mapping.",
              ownerEmployeeId: 1,
              ownerName: "Paa Kwesi Barnes",
              dueDate: "2026-12-10",
              status: "done",
              completionPct: 100,
              assignees: [
                { employeeId: 1, employeeName: "Paa Kwesi Barnes", role: "responsible" },
                { employeeId: 2, employeeName: "Jemima Richards", role: "reviewer" },
              ],
              linkedKrs: [{ linkId: p.id * 10 + 1, keyResultId: "KR-1.1", contributionWeight: 50 }],
            },
            {
              id: p.id * 100 + 2,
              title: "Core Delivery & QA Sign-off",
              description: "End-to-end verification and executive dashboard rollout.",
              ownerEmployeeId: 2,
              ownerName: "Jemima Richards",
              dueDate: idx === 1 ? "2026-11-20" : "2026-12-18",
              status: idx === 0 ? "done" : idx === 1 ? "blocked" : "in_progress",
              completionPct: idx === 0 ? 100 : idx === 1 ? 45 : 50,
              assignees: [{ employeeId: 2, employeeName: "Jemima Richards", role: "responsible" }],
              linkedKrs: [{ linkId: p.id * 10 + 2, keyResultId: "KR-1.2", contributionWeight: 50 }],
            },
          ];

    const sprints: SprintDetail[] = [
      {
        id: p.id * 10 + 1,
        name: "Sprint 1 — Discovery & Sync",
        startDate: "2026-11-15",
        endDate: "2026-11-28",
        allocations: delivs[0]
          ? [{ employeeId: 1, employeeName: "Paa Kwesi Barnes", deliverableId: delivs[0].id, deliverableTitle: delivs[0].title, allocationPct: 60 }]
          : [],
      },
      {
        id: p.id * 10 + 2,
        name: "Sprint 2 — Rollout & KR Linkage",
        startDate: "2026-11-29",
        endDate: "2026-12-12",
        allocations: delivs[1]
          ? [{ employeeId: 2, employeeName: "Jemima Richards", deliverableId: delivs[1].id, deliverableTitle: delivs[1].title, allocationPct: 80 }]
          : [],
      },
    ];

    detailsByProject[p.id] = { deliverables: delivs, sprints };
    const completionPct = computeProjectCompletion(delivs.map((d) => ({ status: d.status, completionPct: d.completionPct })));
    const mappedStatus: ProjectStatus =
      idx === 0 ? "on_track" : idx === 1 ? "at_risk" : "not_started";
    const doneDeliverables = delivs.filter((d) => d.status === "done").length;
    const overdueDeliverables = delivs.filter((d) => d.status !== "done" && d.dueDate && d.dueDate < "2026-12-02").length;
    const nextDue = delivs.find((d) => d.status !== "done" && d.dueDate);

    return {
      id: p.id,
      name: p.name,
      description: p.description,
      status: mappedStatus,
      ownerEmployeeId: idx === 0 ? 1 : 2,
      ownerName: idx === 0 ? "Paa Kwesi Barnes" : "Jemima Richards",
      departmentId: idx + 1,
      departmentName: idx === 0 ? "Platform Engineering" : idx === 1 ? "Cloud Advisory" : "People & Operations",
      sourceSystem: "jira",
      sourceRef: `PROJ-${p.id}`,
      startDate: "2026-11-01",
      targetEndDate: "2026-12-20",
      lastSyncedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      completionPct,
      totalDeliverables: delivs.length,
      doneDeliverables,
      overdueDeliverables,
      nextDueDeliverable: nextDue && nextDue.dueDate ? { id: nextDue.id, title: nextDue.title, dueDate: nextDue.dueDate } : null,
      linkedKrCount: delivs.reduce((acc, d) => acc + d.linkedKrs.length, 0),
    };
  });

  const myDeliverables: MyWorkDeliverable[] = projects.flatMap((p) =>
    (detailsByProject[p.id]?.deliverables ?? []).map((d) => ({
      id: d.id,
      projectId: p.id,
      projectName: p.name,
      title: d.title,
      dueDate: d.dueDate,
      status: d.status,
      completionPct: d.completionPct,
      role: d.assignees[0]?.role ?? "contributor",
      linkedKrs: d.linkedKrs.map((k) => ({ keyResultId: k.keyResultId, contributionWeight: k.contributionWeight })),
    })),
  );

  const myAllocations: MyWorkAllocation[] = projects.flatMap((p) =>
    (detailsByProject[p.id]?.sprints ?? []).flatMap((s) =>
      s.allocations.map((a) => ({
        sprintId: s.id,
        sprintName: s.name,
        startDate: s.startDate,
        endDate: s.endDate,
        deliverableId: a.deliverableId,
        deliverableTitle: a.deliverableTitle,
        allocationPct: a.allocationPct,
      })),
    ),
  );

  return { projects, detailsByProject, myDeliverables, myAllocations };
}

export const ProjectPortfolioView: React.FC<ProjectPortfolioViewProps> = ({ initialProjects }) => {
  const realSession = useRealSession();
  const demo = useMemo(() => buildDemoDashboard(initialProjects), [initialProjects]);

  const [activeTab, setActiveTab] = useState<PmTabKey>("executive");
  const [projects, setProjects] = useState<DashboardProject[]>(demo.projects);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(demo.projects[0]?.id ?? null);
  const [detailDeliverables, setDetailDeliverables] = useState<DeliverableDetail[]>(
    demo.projects[0] ? demo.detailsByProject[demo.projects[0].id]?.deliverables ?? [] : [],
  );
  const [detailSprints, setDetailSprints] = useState<SprintDetail[]>(
    demo.projects[0] ? demo.detailsByProject[demo.projects[0].id]?.sprints ?? [] : [],
  );
  const [myDeliverables, setMyDeliverables] = useState<MyWorkDeliverable[]>(demo.myDeliverables);
  const [myAllocations, setMyAllocations] = useState<MyWorkAllocation[]>(demo.myAllocations);

  const [connector, setConnector] = useState<ConnectorState>({
    connectorName: "jira",
    syncIntervalHours: 6,
    enabled: true,
    lastSyncAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    lastSyncStatus: "ok",
    lastError: null,
    isStale: false,
  });
  const [canManageLinks, setCanManageLinks] = useState(!realSession);
  const [canManageConnector, setCanManageConnector] = useState(!realSession);
  const [canCreateProject, setCanCreateProject] = useState(!realSession);
  const [metaDepartments, setMetaDepartments] = useState<{ id: number; name: string }[]>([]);
  const [metaEmployees, setMetaEmployees] = useState<{ id: number; name: string }[]>([]);

  // Create Project modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newProjName, setNewProjName] = useState("");
  const [newProjDesc, setNewProjDesc] = useState("");
  const [newProjStatus, setNewProjStatus] = useState<ProjectStatus>("on_track");
  const [newProjOwnerId, setNewProjOwnerId] = useState<string>("");
  const [newProjDeptId, setNewProjDeptId] = useState<string>("");
  const [newProjStartDate, setNewProjStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [newProjEndDate, setNewProjEndDate] = useState<string>("");
  const [creatingProject, setCreatingProject] = useState(false);
  const [createProjError, setCreateProjError] = useState<string | null>(null);

  // Filters
  const [departmentFilter, setDepartmentFilter] = useState<string>("ALL");
  const [ownerFilter, setOwnerFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");

  // HR Admin goal link & connector form state
  const [linkDeliverableId, setLinkDeliverableId] = useState<number | null>(null);
  const [linkKrId, setLinkKrId] = useState<string>("");
  const [linkWeight, setLinkWeight] = useState<string>("50");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const loadDashboard = async () => {
    if (!realSession) return;
    setLoading(true);
    const res = await call<{
      projects: DashboardProject[];
      meta?: { departments: { id: number; name: string }[]; employees: { id: number; name: string }[] };
      connector: ConnectorState;
      permissions: { canCreateProject?: boolean; canManageLinks: boolean; canManageConnector: boolean };
    }>("GET", "pm/dashboard");
    setLoading(false);
    if (!res.ok) {
      setErrorMsg(res.data.error ?? "Unable to load project portfolio.");
      return;
    }
    setErrorMsg(null);
    setProjects(res.data.projects);
    setConnector(res.data.connector);
    setCanCreateProject(Boolean(res.data.permissions.canCreateProject));
    setCanManageLinks(res.data.permissions.canManageLinks);
    setCanManageConnector(res.data.permissions.canManageConnector);
    if (res.data.meta) {
      setMetaDepartments(res.data.meta.departments);
      setMetaEmployees(res.data.meta.employees);
    }
    if (res.data.projects.length > 0 && !selectedProjectId) {
      setSelectedProjectId(res.data.projects[0].id);
    }
  };

  useEffect(() => {
    if (realSession) {
      void loadDashboard();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [realSession]);

  const openProjectDetail = async (projectId: number) => {
    setSelectedProjectId(projectId);
    setActiveTab("detail");
    if (!realSession) {
      const entry = demo.detailsByProject[projectId];
      setDetailDeliverables(entry?.deliverables ?? []);
      setDetailSprints(entry?.sprints ?? []);
      return;
    }
    const res = await call<{ deliverables: DeliverableDetail[]; sprints: SprintDetail[] }>(
      "GET",
      `pm/projects/${projectId}`,
    );
    if (res.ok) {
      setDetailDeliverables(res.data.deliverables);
      setDetailSprints(res.data.sprints);
    } else {
      setErrorMsg(res.data.error ?? "Unable to load project details.");
    }
  };

  useEffect(() => {
    if (!realSession || activeTab !== "my_work") return;
    void (async () => {
      const res = await call<{ deliverables: MyWorkDeliverable[]; sprintAllocations: MyWorkAllocation[] }>("GET", "pm/my-work");
      if (res.ok) {
        setMyDeliverables(res.data.deliverables);
        setMyAllocations(res.data.sprintAllocations);
      }
    })();
  }, [realSession, activeTab]);

  const filteredProjects = useMemo(() => {
    return projects.filter((p) => {
      if (departmentFilter !== "ALL" && p.departmentName !== departmentFilter) return false;
      if (ownerFilter !== "ALL" && p.ownerName !== ownerFilter) return false;
      if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
      if (fromDate && p.targetEndDate && p.targetEndDate < fromDate) return false;
      if (toDate && p.targetEndDate && p.targetEndDate > toDate) return false;
      return true;
    });
  }, [projects, departmentFilter, ownerFilter, statusFilter, fromDate, toDate]);

  const departments = useMemo(() => Array.from(new Set(projects.map((p) => p.departmentName))), [projects]);
  const owners = useMemo(() => Array.from(new Set(projects.map((p) => p.ownerName))), [projects]);

  const summary = useMemo(() => {
    const samples = filteredProjects.map((p) => p.completionPct).filter((v): v is number => v !== null);
    const overallCompletion =
      samples.length === 0 ? null : Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
    const overdue = filteredProjects.reduce((acc, p) => acc + p.overdueDeliverables, 0);
    const onTrack = filteredProjects.filter((p) => p.status === "on_track" || p.status === "complete").length;
    const atOrOffRisk = filteredProjects.filter((p) => p.status === "at_risk" || p.status === "off_track").length;
    return { total: filteredProjects.length, overallCompletion, overdue, onTrack, atOrOffRisk };
  }, [filteredProjects]);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? null,
    [projects, selectedProjectId],
  );

  const handleLinkGoal = async (deliverableId: number) => {
    const trimmedKr = linkKrId.trim();
    if (!trimmedKr) return;
    const weightVal = linkWeight.trim() === "" ? null : Number(linkWeight);
    if (!realSession) {
      setDetailDeliverables((prev) =>
        prev.map((d) =>
          d.id === deliverableId
            ? {
                ...d,
                linkedKrs: [
                  ...d.linkedKrs.filter((k) => k.keyResultId !== trimmedKr),
                  { linkId: Date.now(), keyResultId: trimmedKr, contributionWeight: weightVal },
                ],
              }
            : d,
        ),
      );
      setLinkDeliverableId(null);
      setLinkKrId("");
      setFeedback(`Linked deliverable to ${trimmedKr}.`);
      return;
    }
    const res = await call("POST", `pm/deliverables/${deliverableId}/goal-links`, {
      keyResultId: trimmedKr,
      contributionWeight: weightVal,
    });
    if (!res.ok) {
      setErrorMsg(res.data.error ?? "Could not link deliverable to KR.");
      return;
    }
    setLinkDeliverableId(null);
    setLinkKrId("");
    setFeedback(`Linked deliverable to ${trimmedKr}.`);
    if (selectedProjectId) void openProjectDetail(selectedProjectId);
  };

  const handleSyncNow = async (simulateAuthFailure = false) => {
    if (!realSession) {
      setConnector((prev) => ({
        ...prev,
        lastSyncAt: new Date().toISOString(),
        lastSyncStatus: simulateAuthFailure ? "auth_failed" : "ok",
        lastError: simulateAuthFailure ? `${prev.connectorName} authentication failed at ${new Date().toISOString()}.` : null,
        isStale: simulateAuthFailure,
      }));
      setFeedback(simulateAuthFailure ? null : "External project data synchronized.");
      return;
    }
    const res = await call("POST", "pm/sync", {
      connectorName: connector.connectorName,
      simulateAuthFailure,
      projects: [],
    });
    if (!res.ok) {
      setErrorMsg(res.data.error ?? "Sync failed.");
    } else {
      setFeedback("External project sync completed.");
    }
    void loadDashboard();
  };

  const resetCreateProjectForm = () => {
    setNewProjName("");
    setNewProjDesc("");
    setNewProjStatus("on_track");
    setNewProjOwnerId("");
    setNewProjDeptId("");
    setNewProjStartDate(new Date().toISOString().slice(0, 10));
    setNewProjEndDate("");
    setCreateProjError(null);
  };

  const closeCreateModal = () => {
    resetCreateProjectForm();
    setShowCreateModal(false);
  };

  useEffect(() => {
    if (!showCreateModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeCreateModal();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showCreateModal]);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newProjName.trim();
    if (trimmedName.length < 2) {
      setCreateProjError("Project name must be at least 2 characters.");
      return;
    }
    if (newProjStartDate && newProjEndDate && newProjEndDate < newProjStartDate) {
      setCreateProjError("Target end date cannot be earlier than start date.");
      return;
    }
    setCreateProjError(null);

    if (!realSession) {
      const nextId = Math.max(0, ...projects.map((p) => p.id)) + 1;
      const ownerName = newProjOwnerId.trim() || "Paa Kwesi Barnes";
      const deptName = newProjDeptId.trim() || "Platform Engineering";
      const created: DashboardProject = {
        id: nextId,
        name: trimmedName,
        description: newProjDesc.trim(),
        status: newProjStatus,
        ownerEmployeeId: 1,
        ownerName,
        departmentId: 1,
        departmentName: deptName,
        sourceSystem: "scoreview",
        sourceRef: `LOCAL-${nextId}`,
        startDate: newProjStartDate || null,
        targetEndDate: newProjEndDate || null,
        lastSyncedAt: new Date().toISOString(),
        completionPct: null,
        totalDeliverables: 0,
        doneDeliverables: 0,
        overdueDeliverables: 0,
        nextDueDeliverable: null,
        linkedKrCount: 0,
      };
      setProjects((prev) => [created, ...prev]);
      setSelectedProjectId(nextId);
      setFeedback(`Project "${trimmedName}" created.`);
      closeCreateModal();
      return;
    }

    setCreatingProject(true);
    const res = await call<{ project: { id: number; name: string } }>("POST", "pm/projects", {
      name: trimmedName,
      description: newProjDesc.trim(),
      status: newProjStatus,
      ownerEmployeeId: newProjOwnerId ? Number(newProjOwnerId) : null,
      departmentId: newProjDeptId ? Number(newProjDeptId) : null,
      startDate: newProjStartDate || null,
      targetEndDate: newProjEndDate || null,
    });
    setCreatingProject(false);
    if (!res.ok) {
      setCreateProjError(res.data.error ?? "Could not create project.");
      return;
    }
    setFeedback(`Project "${trimmedName}" created.`);
    closeCreateModal();
    await loadDashboard();
  };

  const projectColumns: Column<DashboardProject>[] = [
    {
      header: "Project",
      sortValue: (p) => p.name,
      accessor: (p) => (
        <div>
          <div style={{ fontWeight: typography.weights.bold, color: colors.textPrimary }}>{p.name}</div>
          <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>{p.departmentName}</div>
        </div>
      ),
    },
    {
      header: "Owner",
      sortValue: (p) => p.ownerName,
      accessor: (p) => <span style={{ color: colors.textSecondary }}>{p.ownerName}</span>,
    },
    {
      header: "Status",
      sortValue: (p) => p.status,
      accessor: (p) => (
        <Badge variant={projectStatusVariant(p.status)} size="sm">
          {formatStatusLabel(p.status)}
        </Badge>
      ),
    },
    {
      header: "Completion",
      sortValue: (p) => p.completionPct ?? -1,
      accessor: (p) => (
        <span style={{ fontWeight: typography.weights.bold, color: p.completionPct === null ? colors.textMuted : colors.indigoPrimary, ...typography.tabularNums }}>
          {p.completionPct === null ? "Not set" : `${p.completionPct}%`}
        </span>
      ),
    },
    {
      header: "Next Due Deliverable",
      sortValue: (p) => p.nextDueDeliverable?.dueDate ?? "9999-12-31",
      accessor: (p) =>
        p.nextDueDeliverable ? (
          <div>
            <div style={{ fontSize: typography.sizes.xs, color: colors.textPrimary }}>{p.nextDueDeliverable.title}</div>
            <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>{p.nextDueDeliverable.dueDate}</div>
          </div>
        ) : (
          <span style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>None upcoming</span>
        ),
    },
    {
      header: "Linked KRs",
      sortValue: (p) => p.linkedKrCount,
      accessor: (p) => <Badge variant="neutral" size="sm">{p.linkedKrCount} KRs</Badge>,
    },
    {
      header: "Actions",
      align: "right",
      accessor: (p) => (
        <Button variant="outline" size="sm" onClick={() => void openProjectDetail(p.id)}>
          View Details
        </Button>
      ),
    },
  ];

  const deliverableColumns: Column<DeliverableDetail>[] = [
    {
      header: "Deliverable",
      sortValue: (d) => d.title,
      accessor: (d) => (
        <div>
          <div style={{ fontWeight: typography.weights.bold, color: colors.textPrimary }}>{d.title}</div>
          <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>{d.description}</div>
        </div>
      ),
    },
    {
      header: "Owner & Assignees",
      accessor: (d) => (
        <div style={{ fontSize: typography.sizes.xs }}>
          <div style={{ fontWeight: typography.weights.semibold, color: colors.textPrimary }}>Owner: {d.ownerName}</div>
          {d.assignees.map((a) => (
            <div key={`${a.employeeId}-${a.role}`} style={{ color: colors.textMuted }}>
              {a.employeeName} ({formatStatusLabel(a.role)})
            </div>
          ))}
        </div>
      ),
    },
    {
      header: "Due Date",
      sortValue: (d) => d.dueDate ?? "9999-12-31",
      accessor: (d) => <span style={{ ...typography.tabularNums }}>{d.dueDate ?? "Not set"}</span>,
    },
    {
      header: "Status",
      sortValue: (d) => d.status,
      accessor: (d) => (
        <Badge variant={deliverableStatusVariant(d.status)} size="sm">
          {formatStatusLabel(d.status)}
        </Badge>
      ),
    },
    {
      header: "Completion",
      sortValue: (d) => d.completionPct,
      accessor: (d) => <span style={{ fontWeight: typography.weights.bold, ...typography.tabularNums }}>{d.completionPct}%</span>,
    },
    {
      header: "Linked KRs",
      accessor: (d) => (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
          <div style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap" }}>
            {d.linkedKrs.length === 0 ? (
              <span style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>None</span>
            ) : (
              d.linkedKrs.map((k) => (
                <Badge key={k.linkId} variant="info" size="sm">
                  {k.keyResultId}{k.contributionWeight !== null ? ` (${k.contributionWeight}%)` : ""}
                </Badge>
              ))
            )}
          </div>
          {canManageLinks && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLinkDeliverableId(linkDeliverableId === d.id ? null : d.id)}
            >
              + Link KR
            </Button>
          )}
          {canManageLinks && linkDeliverableId === d.id && (
            <div style={{ display: "flex", gap: "0.25rem", flexWrap: "wrap", marginTop: "0.25rem" }}>
              <input
                aria-label="Key Result ID"
                type="text"
                placeholder="KR-1.1"
                value={linkKrId}
                onChange={(e) => setLinkKrId(e.target.value)}
                style={{ width: 90, padding: "0.25rem 0.4rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
              />
              <input
                aria-label="Contribution Weight %"
                type="number"
                min={0}
                max={100}
                placeholder="50"
                value={linkWeight}
                onChange={(e) => setLinkWeight(e.target.value)}
                style={{ width: 60, padding: "0.25rem 0.4rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
              />
              <Button variant="primary" size="sm" onClick={() => void handleLinkGoal(d.id)}>Save</Button>
            </div>
          )}
        </div>
      ),
    },
  ];

  const tabs: { key: PmTabKey; label: string; hidden?: boolean }[] = [
    { key: "executive", label: "Executive Portfolio" },
    { key: "detail", label: "Project Detail" },
    { key: "my_work", label: "My Work" },
    { key: "connector", label: "Connector & Sync", hidden: !canManageConnector },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
      <ProjectsMiniDashboard
        projects={projects.map((p) => ({ id: p.id, name: p.name, description: p.description, status: p.status.toUpperCase() }))}
        onOpenFull={() => setActiveTab("executive")}
      />

      {/* Stale Sync or Auth Failure Banner (§8–9) */}
      {(connector.isStale || connector.lastSyncStatus === "failed" || connector.lastSyncStatus === "auth_failed") && (
        <div
          role="alert"
          style={{
            padding: "0.75rem 1rem",
            borderRadius: radii.md,
            border: `1px solid ${colors.warningBorder}`,
            backgroundColor: colors.warningBg,
            color: colors.warning,
            fontSize: typography.sizes.xs,
          }}
        >
          <strong>Sync Warning:</strong>{" "}
          {connector.lastSyncStatus === "auth_failed" && canManageConnector && connector.lastError
            ? connector.lastError
            : "External project data may be out of date."}{" "}
          Last successful sync: {connector.lastSyncAt ? new Date(connector.lastSyncAt).toLocaleString() : "Never"}.
        </div>
      )}

      {errorMsg && (
        <div role="alert" style={{ padding: "0.75rem 1rem", borderRadius: radii.md, border: `1px solid ${colors.errorBorder}`, backgroundColor: colors.errorBg, color: colors.error, fontSize: typography.sizes.xs }}>
          {errorMsg}
        </div>
      )}

      {feedback && (
        <div role="status" style={{ padding: "0.75rem 1rem", borderRadius: radii.md, border: `1px solid ${colors.successBorder}`, backgroundColor: colors.successBg, color: colors.success, fontSize: typography.sizes.xs }}>
          {feedback}
        </div>
      )}

      {/* Header & Tabs */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: space[3] }}>
        <div>
          <h2 style={{ fontSize: typography.sizes.xl, fontWeight: typography.weights.bold, color: colors.indigoPrimary, margin: 0 }}>
            Project Management & Deliverables
          </h2>
          <p style={{ fontSize: typography.sizes.xs, color: colors.textSecondary, margin: "0.25rem 0 0 0" }}>
            Read-only project progress synced from {connector.connectorName.toUpperCase()} and linked to Key Results.
          </p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
          <div role="tablist" aria-label="Project Management Views" style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
            {tabs.filter((t) => !t.hidden).map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  role="tab"
                  id={`pm-tab-${tab.key}`}
                  aria-selected={active}
                  aria-controls={`pm-tabpanel-${tab.key}`}
                  onClick={() => setActiveTab(tab.key)}
                  style={{
                    padding: "0.45rem 0.85rem",
                    borderRadius: radii.md,
                    border: `1px solid ${active ? colors.indigoPrimary : colors.border}`,
                    backgroundColor: active ? colors.indigoPrimary : colors.surface,
                    color: active ? colors.surface : colors.textPrimary,
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.semibold,
                    cursor: "pointer",
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
          {canCreateProject && (
            <Button variant="primary" size="sm" onClick={() => setShowCreateModal(true)}>
              <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <Icons.Plus size={14} aria-hidden="true" />
                <span>New Project</span>
              </span>
            </Button>
          )}
        </div>
      </div>

      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-project-modal-title"
          onClick={closeCreateModal}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.45)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
            zIndex: 1000,
          }}
        >
          <form
            onSubmit={(e) => void handleCreateProject(e)}
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              border: `1px solid ${colors.border}`,
              padding: "1.25rem",
              width: "100%",
              maxWidth: 500,
              boxShadow: shadows.lg,
              display: "grid",
              gap: "0.75rem",
            }}
          >
            <h3 id="create-project-modal-title" style={{ margin: 0, fontSize: typography.sizes.lg, color: colors.indigoPrimary }}>
              Create New Project
            </h3>
            {createProjError && (
              <div role="alert" style={{ padding: "0.5rem 0.75rem", borderRadius: radii.md, border: `1px solid ${colors.errorBorder}`, backgroundColor: colors.errorBg, color: colors.error, fontSize: typography.sizes.xs }}>
                {createProjError}
              </div>
            )}
            <div>
              <label htmlFor="pm-new-name" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                Project Name *
              </label>
              <input
                id="pm-new-name"
                type="text"
                required
                autoFocus
                placeholder="e.g. Cloud Security Hardening"
                value={newProjName}
                onChange={(e) => setNewProjName(e.target.value)}
                style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm, boxSizing: "border-box" }}
              />
            </div>
            <div>
              <label htmlFor="pm-new-desc" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                Description & Objectives
              </label>
              <textarea
                id="pm-new-desc"
                rows={2}
                placeholder="Scope, goals, and key deliverables"
                value={newProjDesc}
                onChange={(e) => setNewProjDesc(e.target.value)}
                style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm, fontFamily: "inherit", boxSizing: "border-box" }}
              />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
              <div>
                <label htmlFor="pm-new-status" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                  Status
                </label>
                <select
                  id="pm-new-status"
                  value={newProjStatus}
                  onChange={(e) => setNewProjStatus(e.target.value as ProjectStatus)}
                  style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
                >
                  <option value="not_started">Not Started</option>
                  <option value="on_track">On Track</option>
                  <option value="at_risk">At Risk</option>
                  <option value="off_track">Off Track</option>
                  <option value="complete">Complete</option>
                </select>
              </div>
              <div>
                <label htmlFor="pm-new-dept" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                  Department
                </label>
                {realSession ? (
                  <select
                    id="pm-new-dept"
                    value={newProjDeptId}
                    onChange={(e) => setNewProjDeptId(e.target.value)}
                    style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
                  >
                    <option value="">Unassigned</option>
                    {metaDepartments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                ) : (
                  <select
                    id="pm-new-dept"
                    value={newProjDeptId}
                    onChange={(e) => setNewProjDeptId(e.target.value)}
                    style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
                  >
                    <option value="">Platform Engineering</option>
                    {departments.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                )}
              </div>
            </div>
            <div>
              <label htmlFor="pm-new-owner" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                Project Owner
              </label>
              {realSession ? (
                <select
                  id="pm-new-owner"
                  value={newProjOwnerId}
                  onChange={(e) => setNewProjOwnerId(e.target.value)}
                  style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
                >
                  <option value="">Current User (Default)</option>
                  {metaEmployees.map((emp) => <option key={emp.id} value={emp.id}>{emp.name}</option>)}
                </select>
              ) : (
                <select
                  id="pm-new-owner"
                  value={newProjOwnerId}
                  onChange={(e) => setNewProjOwnerId(e.target.value)}
                  style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
                >
                  <option value="">Paa Kwesi Barnes</option>
                  {owners.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              )}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.65rem" }}>
              <div>
                <label htmlFor="pm-new-start" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                  Start Date
                </label>
                <input
                  id="pm-new-start"
                  type="date"
                  value={newProjStartDate}
                  onChange={(e) => setNewProjStartDate(e.target.value)}
                  style={{ width: "100%", padding: "0.45rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, boxSizing: "border-box" }}
                />
              </div>
              <div>
                <label htmlFor="pm-new-end" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                  Target End Date
                </label>
                <input
                  id="pm-new-end"
                  type="date"
                  value={newProjEndDate}
                  onChange={(e) => setNewProjEndDate(e.target.value)}
                  style={{ width: "100%", padding: "0.45rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, boxSizing: "border-box" }}
                />
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.25rem" }}>
              <Button type="button" variant="outline" size="sm" onClick={closeCreateModal}>Cancel</Button>
              <Button type="submit" variant="primary" size="sm" disabled={creatingProject || newProjName.trim().length < 2}>
                {creatingProject ? "Creating..." : "Create Project"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 1: EXECUTIVE PORTFOLIO */}
      {activeTab === "executive" && (
        <div role="tabpanel" id="pm-tabpanel-executive" aria-labelledby="pm-tab-executive" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.75rem" }}>
            <MetricCard label="Total Projects" value={summary.total} variant="indigo" />
            <MetricCard label="On Track / Complete" value={summary.onTrack} variant="emerald" />
            <MetricCard label="At Risk / Off Track" value={summary.atOrOffRisk} variant="peach" />
            <MetricCard
              label="Overall Completion"
              value={summary.overallCompletion === null ? "Not set" : `${summary.overallCompletion}%`}
              variant="blue"
            />
            <MetricCard label="Overdue Deliverables" value={summary.overdue} variant="rose" />
          </div>

          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center", backgroundColor: colors.surface, padding: "0.75rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}>
            <select aria-label="Filter by department" value={departmentFilter} onChange={(e) => setDepartmentFilter(e.target.value)} style={{ padding: "0.4rem 0.6rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}>
              <option value="ALL">All Departments</option>
              {departments.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select aria-label="Filter by owner" value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} style={{ padding: "0.4rem 0.6rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}>
              <option value="ALL">All Owners</option>
              {owners.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
            <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: "0.4rem 0.6rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}>
              <option value="ALL">All Statuses</option>
              <option value="not_started">Not Started</option>
              <option value="on_track">On Track</option>
              <option value="at_risk">At Risk</option>
              <option value="off_track">Off Track</option>
              <option value="complete">Complete</option>
            </select>
            <input aria-label="From target date" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} style={{ padding: "0.35rem 0.5rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }} />
            <input aria-label="To target date" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} style={{ padding: "0.35rem 0.5rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }} />
          </div>

          {filteredProjects.length === 0 ? (
            <div style={{ padding: "2rem", textAlign: "center", backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm, color: colors.textSecondary }}>
              {canManageConnector
                ? "No projects linked yet. Configure your external project connector and run Sync Now."
                : "No projects assigned to you."}
            </div>
          ) : (
            <DataTable
              columns={projectColumns}
              data={filteredProjects}
              keyExtractor={(p) => p.id}
              loading={loading}
              emptyMessage="No projects match the selected filters."
            />
          )}
        </div>
      )}

      {/* TAB 2: PROJECT DETAIL */}
      {activeTab === "detail" && (
        <div role="tabpanel" id="pm-tabpanel-detail" aria-labelledby="pm-tab-detail" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          {!selectedProject ? (
            <div style={{ padding: "2rem", textAlign: "center", backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm, color: colors.textSecondary }}>
              Select a project from Executive Portfolio to view its deliverables and sprints.
            </div>
          ) : (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: space[3], padding: "1rem", backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, boxShadow: shadows.xs }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                    <h3 style={{ margin: 0, fontSize: typography.sizes.lg, color: colors.textPrimary }}>{selectedProject.name}</h3>
                    <Badge variant={projectStatusVariant(selectedProject.status)} size="sm">{formatStatusLabel(selectedProject.status)}</Badge>
                    <Badge variant="neutral" size="sm">
                      Completion: {selectedProject.completionPct === null ? "Not set" : `${selectedProject.completionPct}%`}
                    </Badge>
                  </div>
                  <p style={{ margin: "0.25rem 0 0", fontSize: typography.sizes.xs, color: colors.textMuted }}>
                    Owner: {selectedProject.ownerName} • Last synced: {selectedProject.lastSyncedAt ? new Date(selectedProject.lastSyncedAt).toLocaleString() : "Never"}
                  </p>
                </div>
                <Button variant="outline" size="sm" onClick={() => setActiveTab("executive")}>
                  Back to Portfolio
                </Button>
              </div>

              {detailDeliverables.length === 0 ? (
                <div style={{ padding: "1.5rem", textAlign: "center", backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm, color: colors.textSecondary }}>
                  No deliverables yet. Completion is <strong>Not set</strong>.
                </div>
              ) : (
                <DataTable
                  columns={deliverableColumns}
                  data={detailDeliverables}
                  keyExtractor={(d) => d.id}
                  emptyMessage="No deliverables yet."
                />
              )}

              <div style={{ backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, padding: "1rem" }}>
                <h4 style={{ margin: "0 0 0.75rem", fontSize: typography.sizes.base, color: colors.indigoPrimary }}>
                  Sprint Allocation View
                </h4>
                {detailSprints.length === 0 ? (
                  <p style={{ margin: 0, fontSize: typography.sizes.xs, color: colors.textMuted }}>No sprints synced for this project.</p>
                ) : (
                  <div style={{ display: "grid", gap: "0.75rem" }}>
                    {detailSprints.map((s) => (
                      <div key={s.id} style={{ padding: "0.75rem", borderRadius: radii.md, border: `1px solid ${colors.borderSubtle}`, backgroundColor: colors.surfaceSubtle }}>
                        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.25rem", marginBottom: "0.4rem" }}>
                          <strong style={{ fontSize: typography.sizes.sm, color: colors.textPrimary }}>{s.name}</strong>
                          <span style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>{s.startDate} → {s.endDate}</span>
                        </div>
                        {s.allocations.length === 0 ? (
                          <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>No sprint allocations recorded.</div>
                        ) : (
                          <div style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                            {s.allocations.map((al, i) => (
                              <div key={i} style={{ display: "flex", justifyContent: "space-between", fontSize: typography.sizes.xs, color: colors.textSecondary }}>
                                <span>{al.employeeName} — {al.deliverableTitle}</span>
                                <strong style={{ color: colors.indigoPrimary }}>{al.allocationPct}% capacity</strong>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: MY WORK */}
      {activeTab === "my_work" && (
        <div role="tabpanel" id="pm-tabpanel-my_work" aria-labelledby="pm-tab-my_work" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
          <div style={{ backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, padding: "1rem" }}>
            <h3 style={{ margin: "0 0 0.75rem", fontSize: typography.sizes.base, color: colors.indigoPrimary }}>
              My Assigned Deliverables
            </h3>
            {myDeliverables.length === 0 ? (
              <p style={{ margin: 0, fontSize: typography.sizes.xs, color: colors.textMuted }}>No deliverables assigned to you.</p>
            ) : (
              <div style={{ display: "grid", gap: "0.5rem" }}>
                {myDeliverables.map((d) => (
                  <div key={d.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", padding: "0.75rem", borderRadius: radii.md, border: `1px solid ${colors.borderSubtle}` }}>
                    <div>
                      <div style={{ fontWeight: typography.weights.bold, fontSize: typography.sizes.sm, color: colors.textPrimary }}>{d.title}</div>
                      <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>
                        {d.projectName} • Role: {formatStatusLabel(d.role)} • Due: {d.dueDate ?? "Not set"}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                      {d.linkedKrs.map((k, idx) => <Badge key={idx} variant="info" size="sm">{k.keyResultId}</Badge>)}
                      <Badge variant={deliverableStatusVariant(d.status)} size="sm">{formatStatusLabel(d.status)} ({d.completionPct}%)</Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, padding: "1rem" }}>
            <h3 style={{ margin: "0 0 0.75rem", fontSize: typography.sizes.base, color: colors.indigoPrimary }}>
              My Current & Upcoming Sprint Allocations
            </h3>
            {myAllocations.length === 0 ? (
              <p style={{ margin: 0, fontSize: typography.sizes.xs, color: colors.textMuted }}>No active sprint allocations.</p>
            ) : (
              <div style={{ display: "grid", gap: "0.5rem" }}>
                {myAllocations.map((a, idx) => (
                  <div key={idx} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0.5rem", padding: "0.65rem 0.75rem", borderRadius: radii.md, backgroundColor: colors.surfaceSubtle, fontSize: typography.sizes.xs }}>
                    <span><strong>{a.sprintName}</strong> ({a.startDate} → {a.endDate}) — {a.deliverableTitle}</span>
                    <strong style={{ color: colors.indigoPrimary }}>{a.allocationPct}% capacity</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CONNECTOR & SYNC (HR Admin only) */}
      {activeTab === "connector" && canManageConnector && (
        <div role="tabpanel" id="pm-tabpanel-connector" aria-labelledby="pm-tab-connector" style={{ backgroundColor: colors.surface, borderRadius: radii.lg, border: `1px solid ${colors.border}`, padding: "1.25rem", display: "flex", flexDirection: "column", gap: "0.85rem" }}>
          <h3 style={{ margin: 0, fontSize: typography.sizes.base, color: colors.indigoPrimary }}>External Project Connector</h3>
          <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
            <div>
              <label htmlFor="pm-connector-name" style={{ display: "block", fontSize: typography.sizes.xs, color: colors.textSecondary, marginBottom: "0.25rem" }}>Source System</label>
              <select
                id="pm-connector-name"
                value={connector.connectorName}
                onChange={(e) => setConnector((prev) => ({ ...prev, connectorName: e.target.value }))}
                style={{ padding: "0.45rem 0.65rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
              >
                <option value="jira">Jira</option>
                <option value="linear">Linear</option>
                <option value="asana">Asana</option>
                <option value="azure_devops">Azure DevOps</option>
              </select>
            </div>
            <div>
              <label htmlFor="pm-sync-interval" style={{ display: "block", fontSize: typography.sizes.xs, color: colors.textSecondary, marginBottom: "0.25rem" }}>Sync Interval (hours)</label>
              <input
                id="pm-sync-interval"
                type="number"
                min={1}
                max={168}
                value={connector.syncIntervalHours}
                onChange={(e) => setConnector((prev) => ({ ...prev, syncIntervalHours: Number(e.target.value) || 6 }))}
                style={{ width: 90, padding: "0.45rem 0.65rem", borderRadius: radii.sm, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs }}
              />
            </div>
            <Button variant="primary" size="sm" onClick={() => void handleSyncNow(false)}>
              <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <Icons.Clock size={14} aria-hidden="true" />
                <span>Sync Now</span>
              </span>
            </Button>
          </div>
          <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>
            Last sync status: <strong>{connector.lastSyncStatus}</strong> • Last sync: {connector.lastSyncAt ? new Date(connector.lastSyncAt).toLocaleString() : "Never"}
          </div>
        </div>
      )}
    </div>
  );
};
