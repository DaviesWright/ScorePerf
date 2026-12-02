// Configurable View & Feature Flags per Role / Tenant.
// Allows toggling module visibility, field exposure, and approval-context panels
// without modifying component code (overrides may be stored in localStorage under `scoreview:viewConfig`).

export type ViewRole = "employee" | "line_manager" | "hr_admin" | "hr_director";

export interface ViewConfig {
  /** Allow employees to browse cross-department colleagues via the Org Chart. */
  employeeOrgChart: boolean;
  /** Show project and shift coverage details alongside leave overlaps in manager approvals. */
  leaveApprovalProjectCoverage: boolean;
  /** Include payroll items in the Home Action Queue (disabled per product baseline). */
  actionQueueIncludePayroll: boolean;
  /** Show all directory fields (no field-level masking enabled). */
  showAllDirectoryFields: boolean;
  /** Optional per-view hidden section keys for tenant/role customization. */
  hiddenSections: string[];
}

export const DEFAULT_VIEW_CONFIG: Record<ViewRole, ViewConfig> = {
  employee: {
    employeeOrgChart: true,
    leaveApprovalProjectCoverage: false,
    actionQueueIncludePayroll: false,
    showAllDirectoryFields: true,
    hiddenSections: [],
  },
  line_manager: {
    employeeOrgChart: true,
    leaveApprovalProjectCoverage: true,
    actionQueueIncludePayroll: false,
    showAllDirectoryFields: true,
    hiddenSections: [],
  },
  hr_admin: {
    employeeOrgChart: true,
    leaveApprovalProjectCoverage: true,
    actionQueueIncludePayroll: false,
    showAllDirectoryFields: true,
    hiddenSections: [],
  },
  hr_director: {
    employeeOrgChart: true,
    leaveApprovalProjectCoverage: true,
    actionQueueIncludePayroll: false,
    showAllDirectoryFields: true,
    hiddenSections: [],
  },
};

export function resolveViewConfig(role: ViewRole): ViewConfig {
  const base = DEFAULT_VIEW_CONFIG[role] ?? DEFAULT_VIEW_CONFIG.employee;
  if (typeof window === "undefined") return base;
  try {
    const raw = window.localStorage.getItem("scoreview:viewConfig");
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<ViewRole, Partial<ViewConfig>>> & Partial<ViewConfig>;
    const roleOverride = parsed[role] ?? {};
    return {
      ...base,
      ...parsed,
      ...roleOverride,
      hiddenSections: Array.isArray(roleOverride.hiddenSections)
        ? roleOverride.hiddenSections
        : Array.isArray(parsed.hiddenSections)
          ? parsed.hiddenSections
          : base.hiddenSections,
    };
  } catch {
    return base;
  }
}
