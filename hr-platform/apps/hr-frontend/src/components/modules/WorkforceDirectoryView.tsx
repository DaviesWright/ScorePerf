"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRealSession } from "../../lib/sessionMode";
import { call } from "./assetApi";
import { useViewState } from "../../lib/useViewState";
import { colors, typography, radii, shadows, space, focusRing, transitions } from "../../design-system/tokens";
import { Badge } from "../../design-system/Badge";
import { Button } from "../../design-system/Button";
import { Icons } from "../../design-system/Icons";
import { DataTable, Column } from "../../design-system/DataTable";
import { MetricCard } from "../../design-system/MetricCard";
import { SlideOver } from "../../design-system/SlideOver";
import { formatDate, formatDateRange } from "../../utils/date";
import { WorkforceMiniDashboard } from "./WorkforceMiniDashboard";
import { EmployeeBulkUploadPanel, EmployeeFourSectionProfilePanel } from "./EmployeeP7Panels";

export interface EmployeeRecord {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  is_active: boolean;
  department_name?: string;
  team_name?: string;
  staff_id?: string;
  job_title?: string;
  subsidiary?: string;
  join_date?: string;
  age?: number;
  contract_type?: string;
  office?: string | null;
}

export interface AssetRecord {
  id: number;
  name: string;
  asset_code: string;
  category_name: string;
  status: string;
  employee_id?: number;
  first_name?: string;
  last_name?: string;
}

export interface EmployeeGroupSquad {
  id: number;
  name: string;
  type: "AGILE_SQUAD" | "CROSS_FUNCTIONAL" | "COMMITTEE";
  leadName: string;
  memberCount: number;
  currentMission: string;
  activeSprint: string;
}

export interface ContractRecord {
  id: number;
  employeeName: string;
  staffId: string;
  contractType: "Permanent" | "Fixed-Term" | "Independent Contractor" | "Executive Retainer";
  startDate: string;
  endDate: string;
  daysToExpiry: number;
  salaryBand: string;
  status: "ACTIVE" | "RENEWAL_DUE" | "EXPIRING_SOON";
}

export interface ProfileChangeRequest {
  id: number;
  employeeName: string;
  staffId: string;
  department: string;
  fieldChanged: string;
  previousValue: string;
  requestedValue: string;
  reason: string;
  status: "PENDING_HR" | "APPROVED" | "REJECTED";
  submittedDate: string;
}

export interface RedeploymentRecord {
  id: number;
  employeeName: string;
  staffId: string;
  currentDepartment: string;
  newDepartment: string;
  currentRole: string;
  newRole: string;
  effectiveDate: string;
  type: "PROMOTION_TRANSFER" | "GEOGRAPHIC_RELOCATION" | "CROSS_PRACTICE_ROTATION";
  status: "IN_PROGRESS" | "COMPLETED" | "PENDING" | "APPROVED" | "REJECTED" | "APPLIED";
  approver: string;
  reason?: string;
}

interface ApiSquad {
  id: number;
  name: string;
  leadEmployeeId: number | null;
  leadName: string | null;
  mission: string;
  activeFocus: string;
  members: { id: number; name: string; jobTitle: string; department: string | null }[];
}

type SquadMemberRecord = ApiSquad["members"][number];

const DEMO_SQUADS: EmployeeGroupSquad[] = [
  {
    id: 1,
    name: "Hyperdrive Edge Performance Squad",
    type: "AGILE_SQUAD",
    leadName: "Philip Aryee",
    memberCount: 7,
    currentMission: "Zero-latency database connection pooling for multi-region African queries.",
    activeSprint: "Sprint 42 (London & Accra edge)",
  },
  {
    id: 2,
    name: "West Africa Talent Onboarding Taskforce",
    type: "CROSS_FUNCTIONAL",
    leadName: "Benedicta Agbesi",
    memberCount: 1,
    currentMission: "Day -14 automated zero-touch contract generation & Ghana Card KYC.",
    activeSprint: "H2 Ramp-up Sprint",
  },
  {
    id: 3,
    name: "Corporate Information Security Committee (ISO 27001)",
    type: "COMMITTEE",
    leadName: "Paa Kwesi Barnes",
    memberCount: 1,
    currentMission: "Annex A 93/93 control enforcement, zero-trust hardware fleet provisioning.",
    activeSprint: "Quarterly Audit",
  },
  {
    id: 4,
    name: "Customer Success & Service Quality Guild",
    type: "CROSS_FUNCTIONAL",
    leadName: "Doreen Wesley",
    memberCount: 3,
    currentMission: "Sub-4 minute first touch ticket resolution across enterprise clients.",
    activeSprint: "NPS Growth Cycle",
  },
];

// Explicit employee IDs from SEEDED_EMPLOYEES where membership is established;
// squads without explicit seed members list only their confirmed lead ID.
const DEMO_SQUAD_MEMBER_IDS: Record<number, number[]> = {
  1: [5, 2, 23, 24, 25, 26, 31],
  2: [2],
  3: [1],
  4: [16, 10, 53],
};

function buildDemoSquadMembers(
  employees: EmployeeRecord[],
  memberIds: number[],
  squadId: number,
  leadName: string,
): SquadMemberRecord[] {
  const uniqueIds = Array.from(new Set(memberIds));
  const resolved = uniqueIds
    .map((id) => employees.find((e) => e.id === id))
    .filter((e): e is EmployeeRecord => Boolean(e))
    .map((e) => ({
      id: e.id,
      name: `${e.first_name} ${e.last_name}`,
      jobTitle: e.role,
      department: e.department_name ?? null,
    }));
  if (resolved.length > 0) return resolved;
  return leadName && leadName !== "No lead set"
    ? [{ id: -squadId, name: leadName, jobTitle: "Squad lead", department: null }]
    : [];
}

interface ApiRedeployment {
  id: number;
  employeeId: number;
  employeeName: string;
  fromDepartment: string | null;
  toDepartment: string | null;
  fromJobTitle: string | null;
  toJobTitle: string;
  effectiveDate: string;
  reason: string;
  status: "pending" | "approved" | "rejected" | "applied";
  requestedBy: string | null;
}

interface WorkforceDirectoryViewProps {
  employees: EmployeeRecord[];
  assets: AssetRecord[];
  selectedInitialEmployee?: EmployeeRecord | null;
  onEmployeeCreated?: (emp: EmployeeRecord) => void;
  onNavigateToSettings?: () => void;
  onNavigateToWorkflows?: () => void;
}

export const WorkforceDirectoryView: React.FC<WorkforceDirectoryViewProps> = ({
  employees,
  assets,
  selectedInitialEmployee = null,
  onEmployeeCreated,
  onNavigateToSettings,
  onNavigateToWorkflows,
}) => {
  // Sub-Navigation Tabs matching HRIS Menu
  const [activeTab, setActiveTab] = useViewState<
    | "overview"
    | "employees"
    | "squads"
    | "contracts"
    | "requests"
    | "redeployment"
    | "schedules"
    | "audit"
  >("WorkforceDirectoryView:activeTab", "overview");

  // Search & Filter state
  const [search, setSearch] = useViewState("WorkforceDirectoryView:search", "");
  const [selectedDept, setSelectedDept] = useViewState("WorkforceDirectoryView:selectedDept", "ALL");
  const [selectedTeam, setSelectedTeam] = useViewState("WorkforceDirectoryView:selectedTeam", "ALL");
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeRecord | null>(selectedInitialEmployee);
  const [showAddModal, setShowAddModal] = useState(false);
  const [activeDrawerTab, setActiveDrawerTab] = useState<"overview" | "assets" | "performance" | "contracts">("overview");
  const [feedback, setFeedback] = useState<string | null>(null);

  // New Employee Form State
  const [newFirstName, setNewFirstName] = useState("");
  const [newLastName, setNewLastName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newRole, setNewRole] = useState("consultant");
  const [newDept, setNewDept] = useState("Cloud & Edge Engineering");
  const [newTeam, setNewTeam] = useState("Hyperdrive Edge Performance Squad");
  const [newContractType, setNewContractType] = useState("Permanent");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Signed in: squads and redeployments are loaded from and saved to the API (with an audit trail).
  // Demo persona picker: the sample data below is used and nothing is saved, which the screen says.
  const realSession = useRealSession();

  // P1.3: Form New Squad & Squad Member Visibility State
  const [showFormSquadModal, setShowFormSquadModal] = useState(false);
  const [newSquadName, setNewSquadName] = useState("");
  const [newSquadMission, setNewSquadMission] = useState("");
  const [newSquadSprint, setNewSquadSprint] = useState("");
  const [newSquadMemberIds, setNewSquadMemberIds] = useState<number[]>([]);
  const [expandedSquadId, setExpandedSquadId] = useState<number | null>(1);
  const [squadMembersMap, setSquadMembersMap] = useState<Record<number, SquadMemberRecord[]>>(() =>
    realSession
      ? {}
      : Object.fromEntries(
          DEMO_SQUADS.map((s) => [
            s.id,
            buildDemoSquadMembers(employees, DEMO_SQUAD_MEMBER_IDS[s.id] ?? [], s.id, s.leadName),
          ]),
        ),
  );
  const [squadsLoading, setSquadsLoading] = useState<boolean>(realSession);
  const [squadsError, setSquadsError] = useState<string | null>(null);
  const [squadSaveError, setSquadSaveError] = useState<string | null>(null);
  const formSquadTriggerWrapRef = React.useRef<HTMLSpanElement | null>(null);
  const squadNameInputRef = React.useRef<HTMLInputElement | null>(null);
  const squadModalRef = React.useRef<HTMLDivElement | null>(null);

  // P1.3: Initiate Redeployment Modal State
  const [showRedeployModal, setShowRedeployModal] = useState(false);
  const [redeployEmpIdx, setRedeployEmpIdx] = useState(0);
  const [redeployToDept, setRedeployToDept] = useState("Cloud Engineering");
  const [redeployToRole, setRedeployToRole] = useState("Senior Consultant");
  const [redeployEffectiveDate, setRedeployEffectiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [redeployReason, setRedeployReason] = useState("");
  const [redeployToDeptId, setRedeployToDeptId] = useState<number | "">("");
  const redeployTriggerWrapRef = React.useRef<HTMLSpanElement | null>(null);
  const redeployEmpSelectRef = React.useRef<HTMLSelectElement | null>(null);
  const redeployModalRef = React.useRef<HTMLDivElement | null>(null);

  const [apiError, setApiError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [apiDepartments, setApiDepartments] = useState<{ id: number; name: string }[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [memberFilter, setMemberFilter] = useState("");
  const [newSquadLeadId, setNewSquadLeadId] = useState<number | "">("");

  // Employee Groups & Squads State
  const [squads, setSquads] = useState<EmployeeGroupSquad[]>(() => (realSession ? [] : DEMO_SQUADS));

  // Employment Contracts State
  const [contracts, setContracts] = useState<ContractRecord[]>([
    {
      id: 1,
      employeeName: "Paa Kwesi Barnes",
      staffId: "SEN/001",
      contractType: "Permanent",
      startDate: "2020-01-01",
      endDate: "2030-12-31",
      daysToExpiry: 1518,
      salaryBand: "GH₵38,000 / mo",
      status: "ACTIVE",
    },
    {
      id: 2,
      employeeName: "Jemima Richards",
      staffId: "SHR/GH/038",
      contractType: "Permanent",
      startDate: "2021-03-01",
      endDate: "2027-02-28",
      daysToExpiry: 482,
      salaryBand: "GH₵24,500 / mo",
      status: "ACTIVE",
    },
    {
      id: 3,
      employeeName: "Benedicta Agbesi",
      staffId: "SEN/004",
      contractType: "Fixed-Term",
      startDate: "2025-11-01",
      endDate: "2026-11-30",
      daysToExpiry: 27,
      salaryBand: "GH₵16,200 / mo",
      status: "RENEWAL_DUE",
    },
    {
      id: 4,
      employeeName: "Kwesi Osei",
      staffId: "SEN/009",
      contractType: "Independent Contractor",
      startDate: "2026-05-01",
      endDate: "2026-11-15",
      daysToExpiry: 12,
      salaryBand: "GH₵18,000 / mo",
      status: "EXPIRING_SOON",
    },
    {
      id: 5,
      employeeName: "Philip Aryee",
      staffId: "SEN/005",
      contractType: "Permanent",
      startDate: "2022-06-15",
      endDate: "2028-06-14",
      daysToExpiry: 588,
      salaryBand: "GH₵28,000 / mo",
      status: "ACTIVE",
    },
  ]);

  // Profile Update Requests State (Screenshot item 4)
  const [profileRequests, setProfileRequests] = useState<ProfileChangeRequest[]>([
    {
      id: 101,
      employeeName: "Doreen Wesley",
      staffId: "SCG153",
      department: "Customer Service",
      fieldChanged: "Emergency Contact / Next of Kin",
      previousValue: "Grace Wesley (Mother) - +233 24 000 0000",
      requestedValue: "Michael Wesley (Spouse) - +233 20 888 9999",
      reason: "Recent marriage statutory registration",
      status: "PENDING_HR",
      submittedDate: "2026-11-02",
    },
    {
      id: 102,
      employeeName: "Kwame Mensah",
      staffId: "KSP/2024/0220",
      department: "Hardware Operations",
      fieldChanged: "Bank Account & PFM Pension Scheme",
      previousValue: "Stanbic Bank Ghana (Acc: 9040001248)",
      requestedValue: "GCB Bank Ltd (Acc: 1020005541)",
      reason: "Consolidated mortgage payment facility",
      status: "PENDING_HR",
      submittedDate: "2026-10-30",
    },
  ]);

  // Redeployment Records State (Screenshot item 5: "Total Redeployments: 2")
  const [redeployments, setRedeployments] = useState<RedeploymentRecord[]>([
    {
      id: 1,
      employeeName: "Dr. Abena Kyeremeh",
      staffId: "SEN/018",
      currentDepartment: "People & Culture",
      newDepartment: "Strategic Advisory & Research",
      currentRole: "Lead Researcher",
      newRole: "Senior Principal Consultant",
      effectiveDate: "2026-11-01",
      type: "PROMOTION_TRANSFER",
      status: "COMPLETED",
      approver: "Richard Barnes (CEO)",
    },
    {
      id: 2,
      employeeName: "Kwesi Osei",
      staffId: "SEN/009",
      currentDepartment: "Accra Engineering Hub",
      newDepartment: "London Cloud Architecture Practice",
      currentRole: "Cloud Engineer",
      newRole: "Senior DevOps Architect",
      effectiveDate: "2026-11-15",
      type: "GEOGRAPHIC_RELOCATION",
      status: "IN_PROGRESS",
      approver: "Paa Kwesi Barnes (Managing Principal)",
    },
  ]);

  // Map employee ID to asset
  useEffect(() => {
    if (!realSession) {
      setSquads(DEMO_SQUADS);
      setSquadsLoading(false);
      setSquadsError(null);
      return;
    }
    let cancelled = false;
    setSquadsLoading(true);
    setSquadsError(null);
    Promise.all([
      call<{ results: ApiSquad[] }>("GET", "squads"),
      call<{ results: ApiRedeployment[] }>("GET", "redeployments"),
      call<{ results: { id: number; name: string }[] }>("GET", "departments"),
    ]).then(([sq, rd, dp]) => {
      if (cancelled) return;
      if (!rd.ok) setApiError(rd.data.error ?? "Could not load redeployments.");
      if (sq.ok) {
        const list = sq.data.results ?? [];
        setSquads(
          list.map((x) => ({
            id: x.id,
            name: x.name,
            type: "CROSS_FUNCTIONAL" as const,
            leadName: x.leadName ?? "No lead set",
            memberCount: x.members.length,
            currentMission: x.mission,
            activeSprint: x.activeFocus,
          })),
        );
        setSquadMembersMap(Object.fromEntries(list.map((x) => [x.id, x.members ?? []])));
        setSquadsError(null);
      } else {
        setSquads([]);
        setSquadMembersMap({});
        setSquadsError(sq.data.error ?? "Could not load squads.");
      }
      if (rd.ok) {
        setRedeployments(
          (rd.data.results ?? []).map((r) => ({
            id: r.id,
            employeeName: r.employeeName,
            staffId: `ID ${r.employeeId}`,
            currentDepartment: r.fromDepartment ?? "Unassigned",
            newDepartment: r.toDepartment ?? "Unassigned",
            currentRole: r.fromJobTitle ?? "",
            newRole: r.toJobTitle,
            effectiveDate: r.effectiveDate,
            type: "CROSS_PRACTICE_ROTATION" as const,
            status: r.status.toUpperCase() as RedeploymentRecord["status"],
            approver: r.requestedBy ? `Requested by ${r.requestedBy}` : "",
            reason: r.reason,
          })),
        );
      }
      if (dp.ok) setApiDepartments(dp.data.results ?? []);
      setSquadsLoading(false);
    }).catch((err) => {
      if (cancelled) return;
      setSquads([]);
      setSquadMembersMap({});
      setSquadsError(
        err instanceof Error && err.message
          ? err.message
          : "Could not load squads. Check your connection and try again.",
      );
      setSquadsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [realSession, reloadKey]);

  const resetSquadModalForm = React.useCallback(() => {
    setNewSquadName("");
    setNewSquadLeadId("");
    setNewSquadMission("");
    setNewSquadSprint("");
    setNewSquadMemberIds([]);
    setMemberFilter("");
    setSquadSaveError(null);
  }, []);

  const closeSquadModal = React.useCallback(() => {
    resetSquadModalForm();
    setShowFormSquadModal(false);
    requestAnimationFrame(() => {
      formSquadTriggerWrapRef.current?.querySelector("button")?.focus();
    });
  }, [resetSquadModalForm]);

  useEffect(() => {
    if (!showFormSquadModal) return;
    const focusTimer = requestAnimationFrame(() => {
      squadNameInputRef.current?.focus();
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeSquadModal();
        return;
      }
      if (e.key === "Tab" && squadModalRef.current) {
        const focusable = Array.from(
          squadModalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showFormSquadModal, closeSquadModal]);

  const resetRedeployModalForm = React.useCallback(() => {
    setRedeployEmpIdx(0);
    setRedeployToDept("Cloud Engineering");
    setRedeployToRole("Senior Consultant");
    setRedeployEffectiveDate(new Date().toISOString().slice(0, 10));
    setRedeployReason("");
    setRedeployToDeptId("");
    setApiError(null);
  }, []);

  const closeRedeployModal = React.useCallback(() => {
    resetRedeployModalForm();
    setShowRedeployModal(false);
    requestAnimationFrame(() => {
      redeployTriggerWrapRef.current?.querySelector("button")?.focus();
    });
  }, [resetRedeployModalForm]);

  useEffect(() => {
    if (!showRedeployModal) return;
    const focusTimer = requestAnimationFrame(() => {
      redeployEmpSelectRef.current?.focus();
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRedeployModal();
        return;
      }
      if (e.key === "Tab" && redeployModalRef.current) {
        const focusable = Array.from(
          redeployModalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(focusTimer);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [showRedeployModal, closeRedeployModal]);

  const createSquad = async () => {
    const memberIds = newSquadMemberIds;
    setSquadSaveError(null);
    if (!realSession) {
      const nextId = Math.max(0, ...squads.map((s) => s.id)) + 1;
      const leadEmp = employees.find((e) => e.id === newSquadLeadId);
      const wantedIds = Array.from(new Set([...memberIds, ...(leadEmp ? [leadEmp.id] : [])]));
      const pickedMembers: SquadMemberRecord[] = wantedIds
        .map((id) => employees.find((e) => e.id === id))
        .filter((e): e is EmployeeRecord => Boolean(e))
        .map((e) => ({
          id: e.id,
          name: `${e.first_name} ${e.last_name}`,
          jobTitle: e.role,
          department: e.department_name ?? null,
        }));
      const lead = leadEmp ? `${leadEmp.first_name} ${leadEmp.last_name}` : "No lead set";
      setSquads((prev) => [
        ...prev,
        {
          id: nextId,
          name: newSquadName.trim(),
          type: "CROSS_FUNCTIONAL",
          leadName: lead,
          memberCount: pickedMembers.length,
          currentMission: newSquadMission.trim() || "Cross-functional delivery squad.",
          activeSprint: newSquadSprint.trim(),
        },
      ]);
      setSquadMembersMap((prev) => ({ ...prev, [nextId]: pickedMembers }));
      setExpandedSquadId(nextId);
    } else {
      setSaving(true);
      const res = await call<{ squad: ApiSquad }>("POST", "squads", {
        name: newSquadName.trim(),
        leadEmployeeId: newSquadLeadId === "" ? null : newSquadLeadId,
        mission: newSquadMission.trim(),
        activeFocus: newSquadSprint.trim(),
        memberIds,
      });
      setSaving(false);
      if (!res.ok) {
        setSquadSaveError(res.data.error ?? "The squad could not be saved.");
        return;
      }
      setSquadSaveError(null);
      setExpandedSquadId(res.data.squad?.id ?? null);
      setReloadKey((k) => k + 1);
    }
    resetSquadModalForm();
    setShowFormSquadModal(false);
    requestAnimationFrame(() => {
      formSquadTriggerWrapRef.current?.querySelector("button")?.focus();
    });
  };

  const submitRedeployment = async () => {
    const emp = employees[redeployEmpIdx] ?? employees[0];
    if (!emp) return;
    if (!realSession) {
      const nextId = Math.max(0, ...redeployments.map((r) => r.id)) + 1;
      setRedeployments((prev) => [
        {
          id: nextId,
          employeeName: `${emp.first_name} ${emp.last_name}`,
          staffId: `SEN/${String(emp.id).padStart(3, "0")}`,
          currentDepartment: emp.department_name || "General",
          newDepartment: redeployToDept.trim() || "Strategic Advisory",
          currentRole: emp.role || "Consultant",
          newRole: redeployToRole.trim() || "Senior Consultant",
          effectiveDate: redeployEffectiveDate,
          type: "CROSS_PRACTICE_ROTATION",
          status: "PENDING",
          approver: "Awaiting HR approval",
          reason: redeployReason.trim(),
        },
        ...prev,
      ]);
    } else {
      if (redeployToDeptId === "") {
        setApiError("Choose the department the employee is moving to.");
        return;
      }
      setSaving(true);
      const res = await call<{ id: number }>("POST", "redeployments", {
        employeeId: emp.id,
        toDepartmentId: redeployToDeptId,
        toJobTitle: redeployToRole.trim(),
        effectiveDate: redeployEffectiveDate,
        reason: redeployReason.trim(),
      });
      setSaving(false);
      if (!res.ok) {
        setApiError(res.data.error ?? "The redeployment could not be saved.");
        return;
      }
      setApiError(null);
      setReloadKey((k) => k + 1);
    }
    closeRedeployModal();
  };

  const decideRedeployment = async (id: number, decision: "approve" | "reject") => {
    if (!realSession) {
      setRedeployments((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: decision === "approve" ? "APPLIED" : "REJECTED" } : r)),
      );
      return;
    }
    const res = await call<{ status: string }>("POST", `redeployments/${id}/decision`, { decision });
    if (!res.ok) {
      setApiError(res.data.error ?? "The decision could not be saved.");
      return;
    }
    setApiError(null);
    setReloadKey((k) => k + 1);
  };

  const employeeAssetMap = useMemo(() => {
    const map = new Map<number, AssetRecord>();
    assets.forEach((a) => {
      if (a.employee_id) map.set(a.employee_id, a);
    });
    return map;
  }, [assets]);

  // Unique departments for filter
  const departments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.department_name) set.add(e.department_name);
    });
    return ["ALL", ...Array.from(set)];
  }, [employees]);

  // Unique teams / squads for filter
  const teams = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.team_name) set.add(e.team_name);
    });
    squads.forEach((s) => set.add(s.name));
    return ["ALL", ...Array.from(set)];
  }, [employees, squads]);

  // Filtered employees
  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      const empTeam = e.team_name || "General Workforce Squad";
      const matchesSearch =
        `${e.first_name} ${e.last_name}`.toLowerCase().includes(search.toLowerCase()) ||
        e.email.toLowerCase().includes(search.toLowerCase()) ||
        e.role.toLowerCase().includes(search.toLowerCase()) ||
        empTeam.toLowerCase().includes(search.toLowerCase()) ||
        (e.staff_id && e.staff_id.toLowerCase().includes(search.toLowerCase()));

      const matchesDept = selectedDept === "ALL" || e.department_name === selectedDept;
      const matchesTeam = selectedTeam === "ALL" || empTeam === selectedTeam;

      return matchesSearch && matchesDept && matchesTeam;
    });
  }, [employees, search, selectedDept, selectedTeam]);

  const handleApproveProfileRequest = (id: number) => {
    setProfileRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: "APPROVED" } : r))
    );
    setFeedback("Profile update request approved and committed to master HRIS records.");
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleRejectProfileRequest = (id: number) => {
    setProfileRequests((prev) =>
      prev.map((r) => (r.id === id ? { ...r, status: "REJECTED" } : r))
    );
    setFeedback("Profile update request declined.");
    setTimeout(() => setFeedback(null), 3000);
  };

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFirstName || !newLastName || !newEmail) return;

    setIsSubmitting(true);
    try {
      const newEmp: EmployeeRecord = {
        id: Date.now(),
        first_name: newFirstName,
        last_name: newLastName,
        email: newEmail,
        role: newRole,
        is_active: true,
        department_name: newDept,
        team_name: newTeam,
        staff_id: `SEN-2026-${String(employees.length + 1).padStart(4, "0")}`,
        contract_type: newContractType,
        join_date: new Date().toISOString().slice(0, 10),
        age: 26,
      };

      onEmployeeCreated?.(newEmp);
      setShowAddModal(false);
      setNewFirstName("");
      setNewLastName("");
      setNewEmail("");
      setFeedback(`Employee ${newFirstName} ${newLastName} enrolled with auto-generated ID ${newEmp.staff_id}.`);
      setTimeout(() => setFeedback(null), 3500);
    } finally {
      setIsSubmitting(false);
    }
  };

  const [focusedControl, setFocusedControl] = useState<string | null>(null);

  const selectedAsset = selectedEmployee ? employeeAssetMap.get(selectedEmployee.id) : null;

  const directoryTabs = [
    { key: "overview" as const, label: "Overview", icon: Icons.CommandCentre },
    { key: "employees" as const, label: "Employee List", icon: Icons.Users, badge: employees.length },
    { key: "squads" as const, label: "Groups / Squads", icon: Icons.Layers, badge: squads.length },
    { key: "contracts" as const, label: "Contracts", icon: Icons.FileText, badge: contracts.filter((c) => c.status !== "ACTIVE").length },
    { key: "requests" as const, label: "Profile Update Requests", icon: Icons.FileCheck, badge: profileRequests.filter((r) => r.status === "PENDING_HR").length },
    { key: "redeployment" as const, label: "Redeployment", icon: Icons.TrendingUp, badge: redeployments.length },
    { key: "schedules" as const, label: "Department Schedules", icon: Icons.Calendar },
    { key: "audit" as const, label: "Audit Log", icon: Icons.ShieldCheck },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") nextIndex = (currentIndex + 1) % directoryTabs.length;
    else if (e.key === "ArrowLeft") nextIndex = (currentIndex - 1 + directoryTabs.length) % directoryTabs.length;
    else if (e.key === "Home") nextIndex = 0;
    else if (e.key === "End") nextIndex = directoryTabs.length - 1;
    if (nextIndex === null) return;
    e.preventDefault();
    const nextTab = directoryTabs[nextIndex];
    setActiveTab(nextTab.key);
    document.getElementById(`wd-tab-${nextTab.key}`)?.focus();
  };

  return (
    <div style={{ padding: "clamp(1rem, 2.5vw, 1.75rem) clamp(1rem, 3vw, 2rem)", maxWidth: "1440px", margin: "0 auto" }}>
      {/* Header & Sub-Navigation */}
      <div style={{ marginBottom: space[5] }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: space[4],
            marginBottom: space[4],
          }}
        >
          <h1
            style={{
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.bold,
              color: colors.textPrimary,
              letterSpacing: "-0.02em",
              margin: 0,
            }}
          >
            Workforce Directory
          </h1>

          <div style={{ display: "flex", gap: space[2], alignItems: "center", flexWrap: "wrap" }}>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onNavigateToSettings?.()}
            >
              <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <Icons.Settings size={14} />
                <span>Employee Settings (13 Modules)</span>
              </span>
            </Button>
            <Button variant="primary" size="sm" onClick={() => setShowAddModal(true)}>
              <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                <Icons.Plus size={14} />
                <span>Add an Employee</span>
              </span>
            </Button>
          </div>
        </div>

        {/* HRIS Sub-Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Workforce directory sections"
          style={{
            display: "flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: space[1],
            borderBottom: `1px solid ${colors.border}`,
            paddingBottom: space[2],
          }}
        >
          {directoryTabs.map((tab, idx) => {
            const isActive = activeTab === tab.key;
            const isFocused = focusedControl === `tab-${tab.key}`;
            return (
              <button
                key={tab.key}
                id={`wd-tab-${tab.key}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls={`wd-tabpanel-${tab.key}`}
                tabIndex={isActive ? 0 : -1}
                onClick={() => setActiveTab(tab.key)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                onFocus={() => setFocusedControl(`tab-${tab.key}`)}
                onBlur={() => setFocusedControl(null)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.45rem",
                  padding: "0.5rem 0.85rem",
                  borderRadius: radii.md,
                  borderTop: "none",
                  borderLeft: "none",
                  borderRight: "none",
                  borderBottom: isActive ? `2px solid ${colors.indigoAction}` : "2px solid transparent",
                  backgroundColor: isActive ? colors.surfaceSubtle : "transparent",
                  color: isActive ? colors.indigoAction : colors.textSecondary,
                  fontWeight: isActive ? typography.weights.semibold : typography.weights.medium,
                  fontSize: typography.sizes.xs,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  transition: transitions.default,
                  outline: "none",
                  boxShadow: isFocused ? focusRing : "none",
                }}
              >
                <tab.icon size={14} color={isActive ? colors.indigoAction : colors.textMuted} aria-hidden="true" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span
                    style={{
                      fontSize: typography.sizes.xs,
                      fontWeight: typography.weights.semibold,
                      padding: "0.05rem 0.45rem",
                      borderRadius: radii.full,
                      backgroundColor: isActive ? colors.indigoAccent : colors.borderSubtle,
                      color: isActive ? colors.surface : colors.textMuted,
                      ...typography.tabularNums,
                    }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: "0.75rem 1rem",
            marginBottom: "1.25rem",
            borderRadius: radii.md,
            backgroundColor: colors.successBg,
            border: `1px solid ${colors.successBorder}`,
            color: colors.success,
            fontSize: typography.sizes.sm,
            fontWeight: 500,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span>{feedback}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setFeedback(null)}
            style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", fontWeight: 700 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 1: HRIS OVERVIEW                                                      */}
      {/* ========================================================================= */}
      {activeTab === "overview" && (
        <div role="tabpanel" id="wd-tabpanel-overview" aria-labelledby="wd-tab-overview">
          <WorkforceMiniDashboard employees={employees} onOpenFull={() => setActiveTab("employees")} />

          {/* Top 4 Metrics Cards: each one drills into the tab that holds the underlying records */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: space[4],
              marginBottom: space[5],
            }}
          >
            <MetricCard
              label="Total Employees"
              value="91"
              subtext="View employee directory →"
              icon={<Icons.Users size={16} />}
              variant="indigo"
              onClick={() => setActiveTab("employees")}
            />
            <MetricCard
              label="Total Redeployments"
              value="2"
              subtext="View redeployments →"
              icon={<Icons.TrendingUp size={16} />}
              variant="emerald"
              onClick={() => setActiveTab("redeployment")}
            />
            <MetricCard
              label="Employees Average Age"
              value="25 Years"
              subtext="View employee directory →"
              icon={<Icons.Calendar size={16} />}
              variant="blue"
              onClick={() => setActiveTab("employees")}
            />
            <MetricCard
              label="Employees Ave. LoS"
              value="7 yrs 4 d"
              subtext="View employee directory →"
              icon={<Icons.ShieldCheck size={16} />}
              variant="neutral"
              onClick={() => setActiveTab("employees")}
            />
          </div>

          {/* Dede AI Headcount & Mobility Briefing */}
          <div
            style={{
              backgroundColor: colors.surface,
              border: `1px solid ${colors.border}`,
              borderLeft: `3px solid ${colors.indigoAccent}`,
              borderRadius: radii.lg,
              padding: `${space[4]} ${space[5]}`,
              marginBottom: space[5],
              display: "flex",
              alignItems: "flex-start",
              gap: space[4],
              boxShadow: shadows.xs,
            }}
          >
            <div
              aria-hidden="true"
              style={{
                width: "32px",
                height: "32px",
                borderRadius: radii.md,
                backgroundColor: colors.indigoSubtle,
                color: colors.indigoAccent,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Icons.Sparkles size={18} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: space[2], marginBottom: space[1] }}>
                <span style={{ fontWeight: typography.weights.bold, color: colors.textPrimary, fontSize: typography.sizes.sm }}>
                  Dede — Workforce Mobility & Statutory Census
                </span>
                <div style={{ display: "flex", gap: space[2], flexWrap: "wrap" }}>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => (onNavigateToWorkflows ? onNavigateToWorkflows() : onNavigateToSettings?.())}
                  >
                    Manage approval workflows
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setFeedback("Announcement broadcast drafted in Dede AI Daily Brief.")}
                  >
                    Publish an announcement
                  </Button>
                </div>
              </div>
              <p style={{ margin: 0, fontSize: typography.sizes.xs, color: colors.textSecondary, lineHeight: 1.55 }}>
                Current workforce headcount stands at <strong>54 staff</strong> across London HQ and Accra Practice. <strong>100% of Ghanaian employees</strong> possess validated Ghana Card PINs and verified SSNIT pension accounts. <strong style={typography.tabularNums}>{redeployments.length} internal redeployments</strong> are active this quarter, cutting external recruitment costs by <strong>GH₵85,000</strong>.
              </p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: space[4], marginTop: space[3] }}>
                <button
                  type="button"
                  onClick={() => setActiveTab("employees")}
                  onFocus={() => setFocusedControl("dede-employees")}
                  onBlur={() => setFocusedControl(null)}
                  style={{
                    backgroundColor: "transparent",
                    border: "none",
                    padding: "2px 4px",
                    borderRadius: radii.sm,
                    fontSize: typography.sizes.xs,
                    color: colors.indigoAction,
                    fontWeight: typography.weights.semibold,
                    cursor: "pointer",
                    textDecoration: "underline",
                    outline: "none",
                    boxShadow: focusedControl === "dede-employees" ? focusRing : "none",
                  }}
                >
                  Browse Employee Directory ({employees.length}) →
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("contracts")}
                  onFocus={() => setFocusedControl("dede-contracts")}
                  onBlur={() => setFocusedControl(null)}
                  style={{
                    backgroundColor: "transparent",
                    border: "none",
                    padding: "2px 4px",
                    borderRadius: radii.sm,
                    fontSize: typography.sizes.xs,
                    color: colors.emeraldDark,
                    fontWeight: typography.weights.semibold,
                    cursor: "pointer",
                    textDecoration: "underline",
                    outline: "none",
                    boxShadow: focusedControl === "dede-contracts" ? focusRing : "none",
                  }}
                >
                  Review Contracts Due for Renewal (2) →
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: EMPLOYEE LIST (Full Workforce Directory)                           */}
      {/* ========================================================================= */}
      {activeTab === "employees" && (() => {
        const hasActiveFilters = Boolean(search) || selectedDept !== "ALL" || selectedTeam !== "ALL";
        const csvEscape = (val: string) => `"${val.replace(/"/g, '""')}"`;

        const employeeColumns: Column<EmployeeRecord>[] = [
          {
            header: "Employee",
            sortValue: (emp) => `${emp.first_name} ${emp.last_name}`,
            accessor: (emp) => (
              <div style={{ display: "flex", alignItems: "center", gap: space[3], minWidth: "200px" }}>
                <div
                  aria-hidden="true"
                  style={{
                    width: "32px",
                    height: "32px",
                    borderRadius: "50%",
                    backgroundColor: colors.indigoSubtle,
                    border: `1px solid ${colors.indigoBorder}`,
                    color: colors.indigoPrimary,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.bold,
                    flexShrink: 0,
                  }}
                >
                  {emp.first_name[0]}
                  {emp.last_name[0]}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: typography.weights.semibold, color: colors.textPrimary, fontSize: typography.sizes.sm }}>
                    {emp.first_name} {emp.last_name}
                  </div>
                  <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted, ...typography.tabularNums }}>
                    {emp.staff_id || `SEN-${String(emp.id).padStart(4, "0")}`} · {emp.email}
                  </div>
                </div>
              </div>
            ),
          },
          {
            header: "Practice / Department",
            sortValue: (emp) => emp.department_name || "General Advisory",
            accessor: (emp) => (
              <span style={{ color: colors.textSecondary, fontSize: typography.sizes.xs }}>
                {emp.department_name || "General Advisory"}
              </span>
            ),
          },
          {
            header: "Team / Squad",
            sortValue: (emp) => emp.team_name || "General Workforce Squad",
            accessor: (emp) => (
              <Badge variant="info" size="sm">
                {emp.team_name || "General Workforce Squad"}
              </Badge>
            ),
          },
          {
            header: "Corporate role",
            sortValue: (emp) => emp.role,
            accessor: (emp) => (
              <Badge variant="neutral" size="sm">
                {emp.role.replace("_", " ").toUpperCase()}
              </Badge>
            ),
          },
          {
            header: "Allocated hardware",
            accessor: (emp) => {
              const asset = employeeAssetMap.get(emp.id);
              return asset ? (
                <div style={{ display: "flex", alignItems: "center", gap: space[1], flexWrap: "wrap", fontSize: typography.sizes.xs }}>
                  <span style={{ fontFamily: typography.fontMono, color: colors.textPrimary, ...typography.tabularNums }}>
                    {asset.asset_code}
                  </span>
                  <span style={{ color: colors.textMuted }}>· {asset.name}</span>
                </div>
              ) : (
                <span style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>Unassigned</span>
              );
            },
          },
          {
            header: "Status",
            sortValue: (emp) => (emp.is_active ? "Active" : "On Leave"),
            accessor: (emp) => (
              <Badge variant={emp.is_active ? "success" : "neutral"} size="sm" dot>
                {emp.is_active ? "Active" : "On Leave"}
              </Badge>
            ),
          },
          {
            header: "Action",
            align: "right",
            accessor: () => (
              <span style={{ fontSize: typography.sizes.xs, color: colors.indigoAction, fontWeight: typography.weights.semibold, whiteSpace: "nowrap" }}>
                Profile →
              </span>
            ),
          },
        ];

        return (
          <div role="tabpanel" id="wd-tabpanel-employees" aria-labelledby="wd-tab-employees">
            <EmployeeBulkUploadPanel />
            <EmployeeFourSectionProfilePanel />

            {/* Filter and Search Toolbar */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: space[3],
                marginBottom: space[4],
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: space[2],
                  flex: "1 1 320px",
                  minWidth: 0,
                  flexWrap: "wrap",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: space[2],
                    backgroundColor: colors.surface,
                    border: `1px solid ${focusedControl === "emp-search" ? colors.borderFocus : colors.border}`,
                    borderRadius: radii.md,
                    padding: "0.4rem 0.75rem",
                    flex: "1 1 220px",
                    minWidth: 0,
                    boxShadow: focusedControl === "emp-search" ? focusRing : "none",
                    transition: transitions.default,
                  }}
                >
                  <Icons.Search size={15} color={colors.textMuted} aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Search employees by name, email, role, team, or staff ID"
                    placeholder="Filter by name, email, role, or Staff ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onFocus={() => setFocusedControl("emp-search")}
                    onBlur={() => setFocusedControl(null)}
                    style={{
                      border: "none",
                      outline: "none",
                      width: "100%",
                      minWidth: 0,
                      fontSize: typography.sizes.sm,
                      color: colors.textPrimary,
                      backgroundColor: "transparent",
                    }}
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Clear search"
                      onClick={() => setSearch("")}
                      onFocus={() => setFocusedControl("emp-search-clear")}
                      onBlur={() => setFocusedControl(null)}
                      style={{
                        background: "none",
                        border: "none",
                        color: colors.textMuted,
                        cursor: "pointer",
                        padding: "2px",
                        borderRadius: radii.sm,
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        outline: "none",
                        boxShadow: focusedControl === "emp-search-clear" ? focusRing : "none",
                      }}
                    >
                      <Icons.X size={14} aria-hidden="true" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Filter by practice or department"
                  value={selectedDept}
                  onChange={(e) => setSelectedDept(e.target.value)}
                  onFocus={() => setFocusedControl("emp-dept")}
                  onBlur={() => setFocusedControl(null)}
                  style={{
                    padding: "0.45rem 0.85rem",
                    borderRadius: radii.md,
                    border: `1px solid ${focusedControl === "emp-dept" ? colors.borderFocus : colors.border}`,
                    backgroundColor: colors.surface,
                    fontSize: typography.sizes.sm,
                    color: colors.textPrimary,
                    outline: "none",
                    cursor: "pointer",
                    flex: "1 1 160px",
                    minWidth: 0,
                    maxWidth: "100%",
                    boxShadow: focusedControl === "emp-dept" ? focusRing : "none",
                  }}
                >
                  {departments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept === "ALL" ? "All Practices" : dept}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by team or squad"
                  value={selectedTeam}
                  onChange={(e) => setSelectedTeam(e.target.value)}
                  onFocus={() => setFocusedControl("emp-team")}
                  onBlur={() => setFocusedControl(null)}
                  style={{
                    padding: "0.45rem 0.85rem",
                    borderRadius: radii.md,
                    border: `1px solid ${focusedControl === "emp-team" ? colors.borderFocus : colors.border}`,
                    backgroundColor: colors.surface,
                    fontSize: typography.sizes.sm,
                    color: colors.textPrimary,
                    outline: "none",
                    cursor: "pointer",
                    flex: "1 1 180px",
                    minWidth: 0,
                    maxWidth: "100%",
                    boxShadow: focusedControl === "emp-team" ? focusRing : "none",
                  }}
                >
                  {teams.map((t) => (
                    <option key={t} value={t}>
                      {t === "ALL" ? "All Teams / Squads" : t}
                    </option>
                  ))}
                </select>

                {hasActiveFilters && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearch("");
                      setSelectedDept("ALL");
                      setSelectedTeam("ALL");
                    }}
                  >
                    Clear filters
                  </Button>
                )}
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: space[3], flexWrap: "wrap" }}>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const csv =
                      "STAFF_ID,NAME,EMAIL,ROLE,DEPARTMENT,TEAM,STATUS\n" +
                      filteredEmployees
                        .map((e) =>
                          [
                            e.staff_id || "SEN-N/A",
                            `${e.first_name} ${e.last_name}`,
                            e.email,
                            e.role,
                            e.department_name || "General",
                            e.team_name || "General Workforce Squad",
                            e.is_active ? "Active" : "On Leave",
                          ]
                            .map(csvEscape)
                            .join(","),
                        )
                        .join("\n");
                    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `scoreview_workforce_${new Date().toISOString().slice(0, 10)}.csv`;
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 0);
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                    <Icons.Download size={13} aria-hidden="true" />
                    <span>Export CSV</span>
                  </span>
                </Button>
                <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted, ...typography.tabularNums }}>
                  Showing <span style={{ fontWeight: typography.weights.semibold, color: colors.textPrimary }}>{filteredEmployees.length}</span> of {employees.length} employees
                </div>
              </div>
            </div>

            {/* Directory Table */}
            <DataTable
              columns={employeeColumns}
              data={filteredEmployees}
              keyExtractor={(emp) => emp.id}
              selectedKey={selectedEmployee?.id ?? null}
              onRowClick={(emp) => setSelectedEmployee(emp)}
              emptyMessage="No employees match the current search or filter criteria."
            />
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* TAB 3: EMPLOYEE GROUPS / SQUADS                                           */}
      {/* ========================================================================= */}
      {activeTab === "redeployment" && (apiError || !realSession) && (
        <div
          role={apiError ? "alert" : "note"}
          style={{
            marginBottom: "1rem",
            padding: "0.6rem 0.85rem",
            borderRadius: radii.md,
            border: `1px solid ${apiError ? colors.errorBorder : colors.border}`,
            backgroundColor: apiError ? colors.errorBg : colors.surfaceSubtle,
            color: apiError ? colors.error : colors.textSecondary,
            fontSize: typography.sizes.xs,
          }}
        >
          {apiError ?? "Demo data: changes here are not saved. Sign in to save squads and redeployments."}
        </div>
      )}

      {activeTab === "squads" && (
        <div role="tabpanel" id="wd-tabpanel-squads" aria-labelledby="wd-tab-squads">
          {!realSession && (
            <div
              role="note"
              style={{
                marginBottom: space[4],
                padding: `${space[2]} ${space[3]}`,
                borderRadius: radii.md,
                border: `1px solid ${colors.border}`,
                backgroundColor: colors.surfaceSubtle,
                color: colors.textSecondary,
                fontSize: typography.sizes.xs,
              }}
            >
              Demo data: changes here are not saved. Sign in to save squads and redeployments.
            </div>
          )}

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: space[3],
              marginBottom: space[5],
            }}
          >
            <h2
              style={{
                fontSize: typography.sizes.lg,
                fontWeight: typography.weights.bold,
                color: colors.textPrimary,
                margin: 0,
              }}
            >
              Squads
            </h2>
            <span ref={formSquadTriggerWrapRef}>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setSquadSaveError(null);
                  setShowFormSquadModal(true);
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <Icons.Plus size={14} aria-hidden="true" />
                  <span>Form New Squad</span>
                </span>
              </Button>
            </span>
          </div>

          {realSession && squadsLoading ? (
            <div
              role="status"
              style={{
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                border: `1px solid ${colors.border}`,
                padding: space[6],
                textAlign: "center",
                color: colors.textSecondary,
                fontSize: typography.sizes.sm,
                boxShadow: shadows.xs,
              }}
            >
              Loading squads…
            </div>
          ) : realSession && squadsError ? (
            <div
              role="alert"
              style={{
                backgroundColor: colors.errorBg,
                borderRadius: radii.lg,
                border: `1px solid ${colors.errorBorder}`,
                padding: space[5],
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: space[3],
                color: colors.error,
                fontSize: typography.sizes.sm,
              }}
            >
              <span>{squadsError}</span>
              <Button variant="outline" size="sm" onClick={() => setReloadKey((k) => k + 1)}>
                Retry
              </Button>
            </div>
          ) : squads.length === 0 ? (
            <div
              style={{
                backgroundColor: colors.surface,
                borderRadius: radii.lg,
                border: `1px solid ${colors.border}`,
                padding: space[6],
                textAlign: "center",
                boxShadow: shadows.xs,
              }}
            >
              <p style={{ margin: `0 0 ${space[3]} 0`, fontSize: typography.sizes.sm, color: colors.textSecondary }}>
                No squads have been formed yet.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSquadSaveError(null);
                  setShowFormSquadModal(true);
                }}
              >
                Form New Squad
              </Button>
            </div>
          ) : (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 360px), 1fr))",
                gap: space[4],
              }}
            >
              {squads.map((squad) => {
                const membersForDisplay: SquadMemberRecord[] =
                  squadMembersMap[squad.id] ??
                  (squad.leadName && squad.leadName !== "No lead set"
                    ? [{ id: -squad.id, name: squad.leadName, jobTitle: "Squad lead", department: null }]
                    : []);
                const displayCount = membersForDisplay.length;
                const isExpanded = expandedSquadId === squad.id;
                const panelId = `wd-squad-members-${squad.id}`;
                const toggleKey = `squad-toggle-${squad.id}`;

                return (
                  <div
                    key={squad.id}
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: radii.lg,
                      border: `1px solid ${colors.border}`,
                      borderTop: `3px solid ${colors.indigoAccent}`,
                      padding: space[5],
                      boxShadow: shadows.xs,
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: space[2],
                        marginBottom: space[2],
                      }}
                    >
                      <h3
                        style={{
                          margin: 0,
                          fontSize: typography.sizes.base,
                          fontWeight: typography.weights.bold,
                          color: colors.textPrimary,
                          lineHeight: 1.35,
                        }}
                      >
                        {squad.name}
                      </h3>
                      <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls={panelId}
                        onClick={() => setExpandedSquadId(isExpanded ? null : squad.id)}
                        onFocus={() => setFocusedControl(toggleKey)}
                        onBlur={() => setFocusedControl(null)}
                        style={{
                          background: "none",
                          border: "none",
                          padding: "2px 4px",
                          borderRadius: radii.sm,
                          fontSize: typography.sizes.xs,
                          fontWeight: typography.weights.semibold,
                          color: colors.indigoAction,
                          cursor: "pointer",
                          outline: "none",
                          boxShadow: focusedControl === toggleKey ? focusRing : "none",
                          whiteSpace: "nowrap",
                          ...typography.tabularNums,
                        }}
                      >
                        {isExpanded ? `Hide members (${displayCount}) ▲` : `View members (${displayCount}) ▼`}
                      </button>
                    </div>

                    <div
                      style={{
                        fontSize: typography.sizes.xs,
                        color: colors.textMuted,
                        marginBottom: space[3],
                        ...typography.tabularNums,
                      }}
                    >
                      Lead: <strong style={{ color: colors.textPrimary }}>{squad.leadName}</strong> ·{" "}
                      {displayCount} {displayCount === 1 ? "Member" : "Members"}
                    </div>

                    <p
                      style={{
                        margin: `0 0 ${space[3]} 0`,
                        fontSize: typography.sizes.sm,
                        color: colors.textSecondary,
                        lineHeight: 1.5,
                      }}
                    >
                      {squad.currentMission}
                    </p>

                    <div
                      style={{
                        fontSize: typography.sizes.xs,
                        color: colors.indigoPrimary,
                        fontWeight: typography.weights.semibold,
                      }}
                    >
                      Active Focus: {squad.activeSprint || "Not specified"}
                    </div>

                    {isExpanded && (
                      <div
                        id={panelId}
                        style={{
                          marginTop: space[3],
                          paddingTop: space[3],
                          borderTop: `1px solid ${colors.borderSubtle}`,
                        }}
                      >
                        <div
                          style={{
                            fontSize: typography.sizes.xs,
                            fontWeight: typography.weights.semibold,
                            color: colors.textMuted,
                            marginBottom: space[2],
                          }}
                        >
                          Squad Members ({displayCount})
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: space[1] }}>
                          {membersForDisplay.map((m) => (
                            <Badge key={m.id} variant="info" size="sm">
                              {m.name}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {showFormSquadModal && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="wd-form-squad-title"
              style={{
                position: "fixed",
                inset: 0,
                backgroundColor: "rgba(15, 23, 42, 0.45)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: space[4],
                zIndex: 1000,
              }}
              onClick={closeSquadModal}
            >
              <div
                ref={squadModalRef}
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: radii.lg,
                  border: `1px solid ${colors.border}`,
                  padding: space[5],
                  width: "100%",
                  maxWidth: 520,
                  maxHeight: "90vh",
                  overflowY: "auto",
                  boxShadow: shadows.lg,
                }}
                onClick={(e) => e.stopPropagation()}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: space[4],
                  }}
                >
                  <h3
                    id="wd-form-squad-title"
                    style={{
                      margin: 0,
                      fontSize: typography.sizes.lg,
                      fontWeight: typography.weights.bold,
                      color: colors.textPrimary,
                    }}
                  >
                    Form New Squad
                  </h3>
                  <button
                    type="button"
                    aria-label="Close modal"
                    onClick={closeSquadModal}
                    onFocus={() => setFocusedControl("squad-modal-close")}
                    onBlur={() => setFocusedControl(null)}
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: colors.textMuted,
                      fontSize: typography.sizes.base,
                      padding: "2px 6px",
                      borderRadius: radii.sm,
                      outline: "none",
                      boxShadow: focusedControl === "squad-modal-close" ? focusRing : "none",
                    }}
                  >
                    ✕
                  </button>
                </div>

                <div style={{ display: "grid", gap: space[3], fontSize: typography.sizes.sm }}>
                  <div>
                    <label
                      htmlFor="wd-squad-name"
                      style={{
                        display: "block",
                        fontSize: typography.sizes.xs,
                        fontWeight: typography.weights.semibold,
                        color: colors.textSecondary,
                        marginBottom: space[1],
                      }}
                    >
                      Squad name
                    </label>
                    <input
                      ref={squadNameInputRef}
                      id="wd-squad-name"
                      type="text"
                      placeholder="e.g., AI Analytics Guild"
                      value={newSquadName}
                      onChange={(e) => setNewSquadName(e.target.value)}
                      onFocus={() => setFocusedControl("squad-name")}
                      onBlur={() => setFocusedControl(null)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: space[2],
                        borderRadius: radii.md,
                        border: `1px solid ${focusedControl === "squad-name" ? colors.borderFocus : colors.border}`,
                        fontSize: typography.sizes.sm,
                        color: colors.textPrimary,
                        outline: "none",
                        boxShadow: focusedControl === "squad-name" ? focusRing : "none",
                      }}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="wd-squad-lead"
                      style={{
                        display: "block",
                        fontSize: typography.sizes.xs,
                        fontWeight: typography.weights.semibold,
                        color: colors.textSecondary,
                        marginBottom: space[1],
                      }}
                    >
                      Squad lead
                    </label>
                    <select
                      id="wd-squad-lead"
                      value={newSquadLeadId}
                      onChange={(e) => setNewSquadLeadId(e.target.value === "" ? "" : Number(e.target.value))}
                      onFocus={() => setFocusedControl("squad-lead")}
                      onBlur={() => setFocusedControl(null)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: space[2],
                        borderRadius: radii.md,
                        border: `1px solid ${focusedControl === "squad-lead" ? colors.borderFocus : colors.border}`,
                        backgroundColor: colors.surface,
                        fontSize: typography.sizes.sm,
                        color: colors.textPrimary,
                        outline: "none",
                        boxShadow: focusedControl === "squad-lead" ? focusRing : "none",
                      }}
                    >
                      <option value="">{realSession ? "Squad lead (you, if you are a manager)" : "Select squad lead"}</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.first_name} {emp.last_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="wd-squad-mission"
                      style={{
                        display: "block",
                        fontSize: typography.sizes.xs,
                        fontWeight: typography.weights.semibold,
                        color: colors.textSecondary,
                        marginBottom: space[1],
                      }}
                    >
                      Mission / objective
                    </label>
                    <input
                      id="wd-squad-mission"
                      type="text"
                      placeholder="Describe the squad's mandate or delivery goal"
                      value={newSquadMission}
                      onChange={(e) => setNewSquadMission(e.target.value)}
                      onFocus={() => setFocusedControl("squad-mission")}
                      onBlur={() => setFocusedControl(null)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: space[2],
                        borderRadius: radii.md,
                        border: `1px solid ${focusedControl === "squad-mission" ? colors.borderFocus : colors.border}`,
                        fontSize: typography.sizes.sm,
                        color: colors.textPrimary,
                        outline: "none",
                        boxShadow: focusedControl === "squad-mission" ? focusRing : "none",
                      }}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="wd-squad-focus"
                      style={{
                        display: "block",
                        fontSize: typography.sizes.xs,
                        fontWeight: typography.weights.semibold,
                        color: colors.textSecondary,
                        marginBottom: space[1],
                      }}
                    >
                      Active Focus
                    </label>
                    <input
                      id="wd-squad-focus"
                      type="text"
                      placeholder="e.g., Sprint 43 or Q4 Reliability"
                      value={newSquadSprint}
                      onChange={(e) => setNewSquadSprint(e.target.value)}
                      onFocus={() => setFocusedControl("squad-focus")}
                      onBlur={() => setFocusedControl(null)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: space[2],
                        borderRadius: radii.md,
                        border: `1px solid ${focusedControl === "squad-focus" ? colors.borderFocus : colors.border}`,
                        fontSize: typography.sizes.sm,
                        color: colors.textPrimary,
                        outline: "none",
                        boxShadow: focusedControl === "squad-focus" ? focusRing : "none",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      maxHeight: 160,
                      overflowY: "auto",
                      border: `1px solid ${colors.border}`,
                      borderRadius: radii.md,
                      padding: space[2],
                    }}
                  >
                    <label
                      htmlFor="wd-squad-member-filter"
                      style={{
                        display: "block",
                        fontSize: typography.sizes.xs,
                        fontWeight: typography.weights.semibold,
                        color: colors.textMuted,
                        marginBottom: space[1],
                        ...typography.tabularNums,
                      }}
                    >
                      Select Members ({newSquadMemberIds.length} selected)
                    </label>
                    <input
                      id="wd-squad-member-filter"
                      type="text"
                      placeholder="Filter people by name or department"
                      value={memberFilter}
                      onChange={(e) => setMemberFilter(e.target.value)}
                      onFocus={() => setFocusedControl("squad-member-filter")}
                      onBlur={() => setFocusedControl(null)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        padding: "0.35rem 0.5rem",
                        marginBottom: space[2],
                        borderRadius: radii.sm,
                        border: `1px solid ${focusedControl === "squad-member-filter" ? colors.borderFocus : colors.border}`,
                        fontSize: typography.sizes.xs,
                        color: colors.textPrimary,
                        outline: "none",
                        boxShadow: focusedControl === "squad-member-filter" ? focusRing : "none",
                      }}
                    />
                    {employees
                      .filter((emp) =>
                        `${emp.first_name} ${emp.last_name} ${emp.department_name ?? ""}`
                          .toLowerCase()
                          .includes(memberFilter.trim().toLowerCase()),
                      )
                      .map((emp) => (
                        <label
                          key={emp.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: space[2],
                            fontSize: typography.sizes.xs,
                            color: colors.textPrimary,
                            padding: "3px 0",
                            cursor: "pointer",
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={newSquadMemberIds.includes(emp.id)}
                            onChange={(e) =>
                              setNewSquadMemberIds((prev) =>
                                e.target.checked ? [...prev, emp.id] : prev.filter((id) => id !== emp.id),
                              )
                            }
                          />
                          {emp.first_name} {emp.last_name} ({emp.department_name || "General"})
                        </label>
                      ))}
                  </div>
                </div>

                {squadSaveError && (
                  <div
                    role="alert"
                    style={{
                      marginTop: space[3],
                      padding: `${space[2]} ${space[3]}`,
                      borderRadius: radii.md,
                      border: `1px solid ${colors.errorBorder}`,
                      backgroundColor: colors.errorBg,
                      color: colors.error,
                      fontSize: typography.sizes.xs,
                    }}
                  >
                    {squadSaveError}
                  </div>
                )}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: space[2], marginTop: space[4] }}>
                  <Button variant="outline" size="sm" onClick={closeSquadModal}>
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!newSquadName.trim() || saving}
                    onClick={() => void createSquad()}
                  >
                    {saving ? "Saving..." : "Create Squad"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 4: CONTRACTS (Screenshot item 3)                                      */}
      {/* ========================================================================= */}
      {activeTab === "contracts" && (() => {
        const contractColumns: Column<ContractRecord>[] = [
          {
            header: "Staff Member",
            sortValue: (c) => c.employeeName,
            accessor: (c) => (
              <div>
                <div style={{ fontWeight: typography.weights.bold, color: colors.textPrimary }}>{c.employeeName}</div>
                <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>{c.staffId}</div>
              </div>
            ),
          },
          {
            header: "Contract Type",
            sortValue: (c) => c.contractType,
            accessor: (c) => <span style={{ color: colors.textPrimary, fontWeight: typography.weights.semibold }}>{c.contractType}</span>,
          },
          {
            header: "Term Period",
            sortValue: (c) => c.daysToExpiry,
            accessor: (c) => (
              <span style={{ color: colors.textSecondary, ...typography.tabularNums }}>
                {formatDateRange(c.startDate, c.endDate)} ({c.daysToExpiry} days left)
              </span>
            ),
          },
          {
            header: "Compensation Band",
            sortValue: (c) => c.salaryBand,
            accessor: (c) => <span style={{ fontWeight: typography.weights.bold, color: colors.emeraldDark }}>{c.salaryBand}</span>,
          },
          {
            header: "Status",
            sortValue: (c) => c.status,
            accessor: (c) => (
              <Badge
                variant={c.status === "ACTIVE" ? "success" : c.status === "RENEWAL_DUE" ? "warning" : "error"}
                size="sm"
              >
                {c.status.replace("_", " ")}
              </Badge>
            ),
          },
          {
            header: "Actions",
            align: "right",
            accessor: (c) =>
              c.status !== "ACTIVE" ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setContracts((prev) => prev.map((item) => (item.id === c.id ? { ...item, status: "ACTIVE", daysToExpiry: 365 } : item)));
                    setFeedback(`Contract extension for ${c.employeeName} finalized.`);
                  }}
                >
                  Extend Contract
                </Button>
              ) : null,
          },
        ];

        return (
          <div role="tabpanel" id="wd-tabpanel-contracts" aria-labelledby="wd-tab-contracts">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: space[3], marginBottom: "1.25rem" }}>
              <div>
                <h2 style={{ fontSize: typography.sizes.lg, fontWeight: 800, color: colors.indigoPrimary, margin: 0 }}>
                  Employment Contracts & Expiry Management
                </h2>
                <p style={{ fontSize: typography.sizes.xs, color: colors.textSecondary, margin: "0.25rem 0 0 0" }}>
                  Track contract types, statutory compensation bands in GH₵, and 30-day expiry renewal alerts.
                </p>
              </div>
            </div>

            <DataTable
              columns={contractColumns}
              data={contracts}
              keyExtractor={(c) => c.id}
              emptyMessage="No employment contracts on file."
            />
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* TAB 5: PROFILE UPDATE REQUESTS (Screenshot item 4)                        */}
      {/* ========================================================================= */}
      {activeTab === "requests" && (() => {
        const requestColumns: Column<ProfileChangeRequest>[] = [
          {
            header: "Employee",
            sortValue: (req) => req.employeeName,
            accessor: (req) => (
              <div>
                <div style={{ fontWeight: typography.weights.bold, color: colors.textPrimary }}>{req.employeeName}</div>
                <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>
                  {req.staffId} • {req.department}
                </div>
              </div>
            ),
          },
          {
            header: "Field Changed",
            sortValue: (req) => req.fieldChanged,
            accessor: (req) => <span style={{ fontWeight: typography.weights.bold, color: colors.indigoPrimary }}>{req.fieldChanged}</span>,
          },
          {
            header: "Previous Value",
            accessor: (req) => <span style={{ color: colors.textMuted, textDecoration: "line-through" }}>{req.previousValue}</span>,
          },
          {
            header: "Requested Value",
            accessor: (req) => <span style={{ color: colors.emeraldDark, fontWeight: typography.weights.semibold }}>{req.requestedValue}</span>,
          },
          {
            header: "Status",
            sortValue: (req) => req.status,
            accessor: (req) => (
              <Badge variant={req.status === "APPROVED" ? "success" : req.status === "REJECTED" ? "error" : "warning"} size="sm">
                {req.status === "PENDING_HR" ? "Pending HR Signoff" : req.status}
              </Badge>
            ),
          },
          {
            header: "Actions",
            align: "right",
            accessor: (req) =>
              req.status === "PENDING_HR" ? (
                <div style={{ display: "flex", gap: "0.35rem", justifyContent: "flex-end" }}>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => handleApproveProfileRequest(req.id)}
                    style={{ backgroundColor: colors.emeraldDark, borderColor: colors.emeraldDark }}
                  >
                    Approve
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => handleRejectProfileRequest(req.id)} style={{ color: colors.error }}>
                    Decline
                  </Button>
                </div>
              ) : null,
          },
        ];

        return (
          <div role="tabpanel" id="wd-tabpanel-requests" aria-labelledby="wd-tab-requests">
            <div style={{ marginBottom: "1.25rem" }}>
              <h2 style={{ fontSize: typography.sizes.lg, fontWeight: 800, color: colors.indigoPrimary, margin: 0 }}>
                Employee Profile Update Requests
              </h2>
              <p style={{ fontSize: typography.sizes.xs, color: colors.textSecondary, margin: "0.25rem 0 0 0" }}>
                Approve self-service changes to statutory KYC, next of kin, and banking details submitted by personnel.
              </p>
            </div>

            <DataTable
              columns={requestColumns}
              data={profileRequests}
              keyExtractor={(req) => req.id}
              emptyMessage="No pending profile update requests."
            />
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* TAB 6: REDEPLOYMENT (Screenshot item 5)                                   */}
      {/* ========================================================================= */}
      {activeTab === "redeployment" && (() => {
        const redeploymentColumns: Column<RedeploymentRecord>[] = [
          {
            header: "Staff Member",
            sortValue: (r) => r.employeeName,
            accessor: (r) => (
              <div>
                <div style={{ fontWeight: typography.weights.bold, color: colors.textPrimary }}>{r.employeeName}</div>
                <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>{r.staffId}</div>
              </div>
            ),
          },
          {
            header: "From Practice / Role",
            accessor: (r) => (
              <span style={{ color: colors.textMuted }}>
                {r.currentDepartment} • {r.currentRole}
              </span>
            ),
          },
          {
            header: "To Practice / Role",
            accessor: (r) => (
              <span style={{ fontWeight: typography.weights.bold, color: colors.indigoPrimary }}>
                {r.newDepartment} • {r.newRole}
              </span>
            ),
          },
          {
            header: "Effective Date",
            sortValue: (r) => r.effectiveDate,
            accessor: (r) => <span style={{ color: colors.textPrimary, fontWeight: typography.weights.semibold }}>{formatDate(r.effectiveDate)}</span>,
          },
          {
            header: "Status",
            sortValue: (r) => r.status,
            accessor: (r) => (
              <div>
                <Badge
                  variant={r.status === "COMPLETED" || r.status === "APPLIED" ? "success" : r.status === "REJECTED" ? "error" : "warning"}
                  size="sm"
                >
                  {r.status.replace("_", " ")}
                </Badge>
                {r.status === "PENDING" && (
                  <div style={{ display: "flex", gap: "0.35rem", marginTop: "0.35rem" }}>
                    <Button variant="primary" size="sm" onClick={() => void decideRedeployment(r.id, "approve")}>
                      Approve
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => void decideRedeployment(r.id, "reject")}>
                      Reject
                    </Button>
                  </div>
                )}
              </div>
            ),
          },
        ];

        return (
          <div role="tabpanel" id="wd-tabpanel-redeployment" aria-labelledby="wd-tab-redeployment">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: space[3], marginBottom: "1.25rem" }}>
              <div>
                <h2 style={{ fontSize: typography.sizes.lg, fontWeight: 800, color: colors.indigoPrimary, margin: 0 }}>
                  Internal Redeployments & Talent Mobility
                </h2>
                <p style={{ fontSize: typography.sizes.xs, color: colors.textSecondary, margin: "0.25rem 0 0 0" }}>
                  Seamless cross-entity transfers between Ghana Practice and UK Advisory, rotations, and internal promotions.
                </p>
              </div>
              <span ref={redeployTriggerWrapRef}>
                <Button variant="primary" size="sm" onClick={() => setShowRedeployModal(true)}>
                  <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                    <Icons.Plus size={14} aria-hidden="true" />
                    <span>Initiate Redeployment</span>
                  </span>
                </Button>
              </span>
            </div>

            {showRedeployModal && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="redeploy-modal-title"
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
                onClick={closeRedeployModal}
              >
                <div
                  ref={redeployModalRef}
                  style={{
                    backgroundColor: colors.surface,
                    borderRadius: radii.lg,
                    border: `1px solid ${colors.border}`,
                    padding: "1.25rem",
                    width: "100%",
                    maxWidth: 480,
                    boxShadow: shadows.lg,
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <h3 id="redeploy-modal-title" style={{ margin: "0 0 0.75rem", fontSize: typography.sizes.lg, color: colors.indigoPrimary }}>
                    Initiate Internal Redeployment
                  </h3>
                  {apiError && (
                    <div
                      role="alert"
                      style={{
                        marginBottom: "0.75rem",
                        padding: "0.5rem 0.75rem",
                        borderRadius: radii.md,
                        border: `1px solid ${colors.errorBorder}`,
                        backgroundColor: colors.errorBg,
                        color: colors.error,
                        fontSize: typography.sizes.xs,
                      }}
                    >
                      {apiError}
                    </div>
                  )}
                  <div style={{ display: "grid", gap: "0.65rem", fontSize: typography.sizes.sm }}>
                    <div>
                      <label htmlFor="redeploy-emp-select" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                        Employee
                      </label>
                      <select
                        id="redeploy-emp-select"
                        ref={redeployEmpSelectRef}
                        value={redeployEmpIdx}
                        onChange={(e) => setRedeployEmpIdx(Number(e.target.value))}
                        style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}
                      >
                        {employees.map((emp, idx) => (
                          <option key={emp.id} value={idx}>
                            {emp.first_name} {emp.last_name} ({emp.department_name || "General"})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor={realSession ? "redeploy-dept-select" : "redeploy-dept-input"} style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                        New Practice / Department
                      </label>
                      {realSession ? (
                        <select
                          id="redeploy-dept-select"
                          value={redeployToDeptId}
                          onChange={(e) => setRedeployToDeptId(e.target.value === "" ? "" : Number(e.target.value))}
                          style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}
                        >
                          <option value="">Select department</option>
                          {apiDepartments.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id="redeploy-dept-input"
                          type="text"
                          placeholder="e.g. Cloud Engineering"
                          value={redeployToDept}
                          onChange={(e) => setRedeployToDept(e.target.value)}
                          style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, boxSizing: "border-box" }}
                        />
                      )}
                    </div>
                    <div>
                      <label htmlFor="redeploy-role-input" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                        New Role Title
                      </label>
                      <input
                        id="redeploy-role-input"
                        type="text"
                        placeholder="e.g. Senior Consultant"
                        value={redeployToRole}
                        onChange={(e) => setRedeployToRole(e.target.value)}
                        style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label htmlFor="redeploy-date-input" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                        Effective Date
                      </label>
                      <input
                        id="redeploy-date-input"
                        type="date"
                        value={redeployEffectiveDate}
                        onChange={(e) => setRedeployEffectiveDate(e.target.value)}
                        style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label htmlFor="redeploy-reason-input" style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: typography.weights.semibold, color: colors.textSecondary, marginBottom: "0.25rem" }}>
                        Reason (minimum 5 characters)
                      </label>
                      <textarea
                        id="redeploy-reason-input"
                        placeholder="Explain the business or mobility rationale"
                        value={redeployReason}
                        onChange={(e) => setRedeployReason(e.target.value)}
                        rows={2}
                        style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontFamily: "inherit", boxSizing: "border-box" }}
                      />
                    </div>
                    <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>
                      HR approves the request. The employee&apos;s department and job title change on the effective date, and every step is recorded in the audit trail.
                    </div>
                  </div>
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "1rem" }}>
                    <Button variant="outline" size="sm" onClick={closeRedeployModal}>Cancel</Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={saving || redeployReason.trim().length < 5 || !redeployToRole.trim()}
                      onClick={() => void submitRedeployment()}
                    >
                      {saving ? "Saving..." : "Submit for HR approval"}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            <DataTable
              columns={redeploymentColumns}
              data={redeployments}
              keyExtractor={(r) => r.id}
              emptyMessage="No internal redeployments recorded."
            />
          </div>
        );
      })()}

      {/* ========================================================================= */}
      {/* TAB 7: DEPARTMENT SCHEDULES & AUDIT LOG                                   */}
      {/* ========================================================================= */}
      {(activeTab === "schedules" || activeTab === "audit") && (
        <div
          role="tabpanel"
          id={`wd-tabpanel-${activeTab}`}
          aria-labelledby={`wd-tab-${activeTab}`}
          style={{
            backgroundColor: colors.surface,
            borderRadius: radii.lg,
            border: `1px solid ${colors.border}`,
            padding: "2rem",
            textAlign: "center",
            boxShadow: shadows.xs,
          }}
        >
          <h3 style={{ margin: "0 0 0.5rem 0", fontSize: typography.sizes.base, fontWeight: 700, color: colors.textPrimary }}>
            {activeTab === "schedules" ? "Department Schedules & Shift Rosters" : "HRIS Immutable Compliance Audit Trail"}
          </h3>
          <p style={{ margin: "0 0 1.25rem 0", fontSize: typography.sizes.xs, color: colors.textMuted, maxWidth: "480px", marginInline: "auto" }}>
            {activeTab === "schedules"
              ? "Department rotas, on-call schedules, and hybrid desk allocations are synchronized with biometric gate access in Accra and London."
              : "Every employee contract change, role promotion, and banking update is logged with who made it and when."}
          </p>
          {activeTab === "schedules" ? (
            <Button variant="primary" size="sm" onClick={() => setFeedback("Schedule synchronization confirmed.")}>
              Synchronize Biometrics
            </Button>
          ) : (
            <Button variant="primary" size="sm" onClick={() => setFeedback("Immutable audit trail integrity verified.")}>
              Verify Audit Integrity
            </Button>
          )}
        </div>
      )}

      {/* ========================================================================= */}
      {/* SLIDE-OVER: DEEP EMPLOYEE HCM PROFILE                                     */}
      {/* ========================================================================= */}
      <SlideOver
        isOpen={Boolean(selectedEmployee)}
        onClose={() => setSelectedEmployee(null)}
        title={selectedEmployee ? `${selectedEmployee.first_name} ${selectedEmployee.last_name}` : ""}
        subtitle={selectedEmployee ? `${selectedEmployee.department_name || "General Advisory"} • ${selectedEmployee.role.replace("_", " ").toUpperCase()}` : ""}
      >
        {selectedEmployee && (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
            {/* Drawer Tabs */}
            <div style={{ display: "flex", borderBottom: `1px solid ${colors.border}`, gap: "1.25rem" }}>
              {[
                { id: "overview", label: "Overview" },
                { id: "assets", label: "Hardware & Assets" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveDrawerTab(tab.id as typeof activeDrawerTab)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: "0.5rem 0",
                    borderBottom: activeDrawerTab === tab.id ? `2px solid ${colors.brandBlue}` : "2px solid transparent",
                    color: activeDrawerTab === tab.id ? colors.brandBlue : colors.textMuted,
                    fontWeight: activeDrawerTab === tab.id ? typography.weights.semibold : typography.weights.regular,
                    fontSize: typography.sizes.sm,
                    cursor: "pointer",
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Overview Drawer Tab */}
            {activeDrawerTab === "overview" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div style={{ backgroundColor: colors.surfaceSubtle, padding: "1rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}>
                  <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted, marginBottom: "0.25rem" }}>Staff Identification</div>
                  <div style={{ fontSize: typography.sizes.sm, fontWeight: 700, color: colors.textPrimary }}>
                    {selectedEmployee.staff_id || `SEN-${String(selectedEmployee.id).padStart(4, "0")}`}
                  </div>
                  <div style={{ fontSize: "11px", color: colors.textSecondary, marginTop: "2px" }}>
                    Official Email: {selectedEmployee.email}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
                  <div style={{ backgroundColor: colors.surfaceSubtle, padding: "0.75rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}>
                    <div style={{ fontSize: "11px", color: colors.textMuted }}>Contract Type</div>
                    <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textPrimary, marginTop: "2px" }}>
                      {selectedEmployee.contract_type || "Permanent"}
                    </div>
                  </div>
                  <div style={{ backgroundColor: colors.surfaceSubtle, padding: "0.75rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}>
                    <div style={{ fontSize: "11px", color: colors.textMuted }}>Practice Entity</div>
                    <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textPrimary, marginTop: "2px" }}>
                      Ghana Hub Practice
                    </div>
                  </div>
                </div>

                <div style={{ backgroundColor: colors.surfaceSubtle, padding: "0.75rem 1rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}>
                  <div style={{ fontSize: "11px", color: colors.textMuted, marginBottom: "0.25rem" }}>Assigned Team / Squad</div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", padding: "0.25rem 0.6rem", borderRadius: radii.full, backgroundColor: "#eff6ff", border: "1px solid #bfdbfe", color: "#1e40af", fontSize: "12px", fontWeight: 700 }}>
                    <Icons.Layers size={13} color="#2563eb" />
                    <span>{selectedEmployee.team_name || "General Workforce Squad"}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Hardware Fleet Drawer Tab */}
            {activeDrawerTab === "assets" && (
              <div>
                {selectedAsset ? (
                  <div style={{ backgroundColor: colors.surfaceSubtle, padding: "1rem", borderRadius: radii.md, border: `1px solid ${colors.border}` }}>
                    <Badge variant="success" size="sm">Provisioned</Badge>
                    <div style={{ fontSize: typography.sizes.sm, fontWeight: 700, color: colors.textPrimary, marginTop: "0.5rem" }}>
                      {selectedAsset.name}
                    </div>
                    <div style={{ fontSize: "11px", color: colors.textMuted, fontFamily: typography.fontMono, marginTop: "2px" }}>
                      Asset Code: {selectedAsset.asset_code} • Category: {selectedAsset.category_name}
                    </div>
                  </div>
                ) : (
                  <div style={{ textAlign: "center", padding: "2rem", color: colors.textMuted, fontSize: typography.sizes.xs }}>
                    No hardware assets currently provisioned to this employee.
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </SlideOver>

      {/* ========================================================================= */}
      {/* MODAL: ADD AN EMPLOYEE                                                    */}
      {/* ========================================================================= */}
      {showAddModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1000,
            padding: "1rem",
          }}
        >
          <div
            style={{
              backgroundColor: colors.surface,
              borderRadius: radii.xl,
              border: `1px solid ${colors.border}`,
              width: "100%",
              maxWidth: "520px",
              boxShadow: shadows.lg,
              overflow: "hidden",
            }}
          >
            <div style={{ padding: "1.25rem 1.5rem", borderBottom: `1px solid ${colors.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Icons.Users size={18} color={colors.indigoPrimary} />
                <h3 style={{ margin: 0, fontSize: typography.sizes.base, fontWeight: 700, color: colors.indigoPrimary }}>
                  Enroll New Employee (HRIS)
                </h3>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: colors.textMuted, fontSize: "16px" }}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} style={{ padding: "1.25rem 1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textSecondary, marginBottom: "0.3rem" }}>
                    First Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Kwame"
                    value={newFirstName}
                    onChange={(e) => setNewFirstName(e.target.value)}
                    style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm }}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textSecondary, marginBottom: "0.3rem" }}>
                    Last Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Mensah"
                    value={newLastName}
                    onChange={(e) => setNewLastName(e.target.value)}
                    style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textSecondary, marginBottom: "0.3rem" }}>
                  Corporate Email
                </label>
                <input
                  type="email"
                  placeholder="kwame.mensah@consultech.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm }}
                  required
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textSecondary, marginBottom: "0.3rem" }}>
                    Practice / Department
                  </label>
                  <select
                    value={newDept}
                    onChange={(e) => setNewDept(e.target.value)}
                    style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm }}
                  >
                    <option value="Cloud & Edge Engineering">Cloud & Edge Engineering</option>
                    <option value="Enterprise Advisory">Enterprise Advisory</option>
                    <option value="People & Culture">People & Culture</option>
                    <option value="Hardware Operations">Hardware Operations</option>
                    <option value="Customer Service">Customer Service</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textSecondary, marginBottom: "0.3rem" }}>
                    Assigned Team / Squad
                  </label>
                  <select
                    value={newTeam}
                    onChange={(e) => setNewTeam(e.target.value)}
                    style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm }}
                  >
                    <option value="Hyperdrive Edge Performance Squad">Hyperdrive Edge Performance Squad</option>
                    <option value="West Africa Talent Onboarding Taskforce">West Africa Talent Onboarding Taskforce</option>
                    <option value="Corporate Information Security Committee">Corporate Information Security Committee</option>
                    <option value="Customer Success & Service Quality Guild">Customer Success & Service Quality Guild</option>
                    <option value="People Operations Team">People Operations Team</option>
                    <option value="Executive Committee">Executive Committee</option>
                    <option value="Solutions Delivery Squad">Solutions Delivery Squad</option>
                    <option value="Workforce Logistics & Facilities Squad">Workforce Logistics & Facilities Squad</option>
                    <option value="Corporate Governance & Audit Committee">Corporate Governance & Audit Committee</option>
                    <option value="General Workforce Squad">General Workforce Squad</option>
                  </select>
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textSecondary, marginBottom: "0.3rem" }}>
                  Contract Type
                </label>
                <select
                  value={newContractType}
                  onChange={(e) => setNewContractType(e.target.value)}
                  style={{ width: "100%", padding: "0.5rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.sm }}
                >
                  <option value="Permanent">Permanent</option>
                  <option value="Fixed-Term">Fixed-Term</option>
                  <option value="Independent Contractor">Independent Contractor</option>
                </select>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "0.5rem" }}>
                <Button variant="outline" size="sm" type="button" onClick={() => setShowAddModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit" disabled={isSubmitting}>
                  {isSubmitting ? "Enrolling..." : "Enroll Employee"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
