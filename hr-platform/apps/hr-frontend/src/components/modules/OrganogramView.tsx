"use client";

import React, { useMemo, useState } from "react";
import { colors, radii, shadows, space, text, typography } from "../../design-system/tokens";
import { MetricCard } from "../../design-system/MetricCard";
import { DataTable, Column } from "../../design-system/DataTable";
import { Badge } from "../../design-system/Badge";
import { Button } from "../../design-system/Button";
import { Icons } from "../../design-system/Icons";
import {
  SEEDED_DEPARTMENTS,
  SEEDED_EMPLOYEES,
  SEEDED_PERFORMANCE_RECORDS,
  SeedEmployee,
} from "../../data/enterpriseSeedData";
import type { ExperienceContext } from "../../domain/orgCore";

export interface OrgPerson {
  id: number;
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  department: string | null;
  office: string | null;
  managerId: number | null;
  managerName: string | null;
  dottedManagerId?: number | null;
  dottedManagerName?: string | null;
}

export function OrganogramView() {
  const [employees] = useState<SeedEmployee[]>(SEEDED_EMPLOYEES);
  const [selectedDepartment, setSelectedDepartment] = useState<string>("ALL");
  const [selectedExperience, setSelectedExperience] = useState<ExperienceContext | "ALL">("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [viewMode, setViewMode] = useState<"tree" | "flowchart" | "matrix_table">("tree");
  const [orgDepthLevel, setOrgDepthLevel] = useState<2 | 3>(2); // P8: Default to first 2 levels (Company -> Department)
  const [rootFocusId, setRootFocusId] = useState<number>(1); // Default root: #1 Paa Kwesi Barnes
  const [collapsedIds, setCollapsedIds] = useState<Record<number, boolean>>({});
  const [selectedPerson, setSelectedPerson] = useState<SeedEmployee | null>(SEEDED_EMPLOYEES[0]);

  // Build adjacency map (managerId -> direct reports) and compute subtree sizes
  const { childrenMap, subtreeCountMap, depthMap } = useMemo(() => {
    const cMap = new Map<number, SeedEmployee[]>();
    for (const emp of employees) {
      if (emp.managerId !== null) {
        const list = cMap.get(emp.managerId) || [];
        list.push(emp);
        cMap.set(emp.managerId, list);
      }
    }

    const sMap = new Map<number, number>();
    const countSubtree = (id: number): number => {
      if (sMap.has(id)) return sMap.get(id)!;
      const directs = cMap.get(id) || [];
      let total = directs.length;
      for (const d of directs) {
        total += countSubtree(d.id);
      }
      sMap.set(id, total);
      return total;
    };
    for (const emp of employees) countSubtree(emp.id);

    const dMap = new Map<number, number>();
    const computeDepth = (emp: SeedEmployee, visited = new Set<number>()): number => {
      if (dMap.has(emp.id)) return dMap.get(emp.id)!;
      if (!emp.managerId || visited.has(emp.id)) {
        dMap.set(emp.id, 0);
        return 0;
      }
      visited.add(emp.id);
      const parent = employees.find((e) => e.id === emp.managerId);
      const depth = parent ? computeDepth(parent, visited) + 1 : 0;
      dMap.set(emp.id, depth);
      return depth;
    };
    for (const emp of employees) computeDepth(emp);

    return { childrenMap: cMap, subtreeCountMap: sMap, depthMap: dMap };
  }, [employees]);

  const perfByEmpId = useMemo(
    () => new Map(SEEDED_PERFORMANCE_RECORDS.map((p) => [p.employeeId, p])),
    []
  );

  // Filter employees for search/table or highlight in tree
  const filteredEmployees = useMemo(() => {
    return employees.filter((e) => {
      if (selectedDepartment !== "ALL" && e.departmentId !== selectedDepartment) return false;
      if (selectedExperience !== "ALL" && !e.experiences.includes(selectedExperience)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          e.name.toLowerCase().includes(q) ||
          e.jobTitle.toLowerCase().includes(q) ||
          e.departmentName.toLowerCase().includes(q) ||
          e.staffId.toLowerCase().includes(q) ||
          e.architecturalRole.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [employees, selectedDepartment, selectedExperience, searchQuery]);

  const toggleCollapse = (id: number) => {
    setCollapsedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const expandAll = () => setCollapsedIds({});
  const collapseToDeptHeads = () => {
    const next: Record<number, boolean> = {};
    for (const e of employees) {
      if ((depthMap.get(e.id) ?? 0) >= 2 && (childrenMap.get(e.id)?.length ?? 0) > 0) {
        next[e.id] = true;
      }
    }
    setCollapsedIds(next);
  };

  // Experience summary counts
  const essCount = employees.filter((e) => e.experiences.includes("ESS")).length;
  const mssCount = employees.filter((e) => e.experiences.includes("MSS")).length;
  const hrmsCount = employees.filter((e) => e.experiences.includes("HRMS")).length;

  const renderTreeNode = (emp: SeedEmployee, level: number): React.ReactNode => {
    const directs = childrenMap.get(emp.id) || [];
    const totalSubtree = subtreeCountMap.get(emp.id) || 0;
    const isCollapsed = !!collapsedIds[emp.id];
    const isSelected = selectedPerson?.id === emp.id;

    // Check if this node or any descendant matches current filters
    const matchesFilter = filteredEmployees.some((f) => f.id === emp.id);

    return (
      <div
        key={emp.id}
        className={level === 0 ? "org-tree-root" : "org-tree-branch"}
        style={{
          borderLeft: level === 0 ? "none" : `2px solid ${colors.border}`,
          marginTop: space[3],
        }}
      >
        <div
          role="button"
          tabIndex={0}
          aria-pressed={isSelected}
          onClick={() => setSelectedPerson(emp)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setSelectedPerson(emp);
            }
          }}
          style={{
            backgroundColor: isSelected ? colors.indigoSubtle : colors.surface,
            border: `1.5px solid ${isSelected ? colors.indigoAction : matchesFilter ? colors.borderStrong : colors.borderSubtle}`,
            borderLeft: emp.experiences.includes("HRMS")
              ? `4px solid ${colors.textPrimary}`
              : emp.experiences.includes("MSS")
              ? `4px solid ${colors.indigoAction}`
              : `4px solid ${colors.emeraldDark}`,
            borderRadius: radii.md,
            padding: space[3],
            boxShadow: isSelected ? shadows.md : shadows.xs,
            opacity: matchesFilter ? 1 : 0.45,
            cursor: "pointer",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: space[3],
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: space[3], minWidth: 0, flex: "1 1 220px" }}>
            {directs.length > 0 ? (
              <button
                type="button"
                aria-expanded={!isCollapsed}
                aria-label={isCollapsed ? `Expand ${emp.name}` : `Collapse ${emp.name}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleCollapse(emp.id);
                }}
                onKeyDown={(e) => e.stopPropagation()}
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: radii.sm,
                  border: `1px solid ${colors.borderStrong}`,
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.textPrimary,
                  fontWeight: 700,
                  fontSize: typography.sizes.sm,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {isCollapsed ? "+" : "−"}
              </button>
            ) : (
              <span
                aria-hidden="true"
                style={{
                  width: "28px",
                  height: "28px",
                  borderRadius: "50%",
                  backgroundColor: colors.surfaceSubtle,
                  color: colors.textSecondary,
                  fontSize: typography.sizes.xs,
                  fontWeight: 700,
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}
              >
                {emp.firstName[0]}
                {emp.lastName[0]}
              </span>
            )}

            <div style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
                <span style={{ fontSize: text.bodyStrong.fontSize, fontWeight: 700, color: colors.textPrimary }}>
                  {emp.name}
                </span>
                <span style={{ fontSize: typography.sizes.xs, fontFamily: typography.fontMono, color: colors.textMuted }}>
                  {emp.staffId}
                </span>
                <Badge variant="neutral" size="sm">
                  {emp.grade} · {emp.architecturalRole}
                </Badge>
              </div>
              <div style={{ fontSize: typography.sizes.xs, color: colors.textSecondary, marginTop: "2px" }}>
                <strong>{emp.jobTitle}</strong> · {emp.departmentName} ({emp.office})
                {emp.dottedManagerName && (
                  <span style={{ color: colors.indigoAction, marginLeft: space[2] }}>
                    · Dotted Line: {emp.dottedManagerName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: Three-Experience Badges & Subtree Counter */}
          <div style={{ display: "flex", alignItems: "center", gap: space[2], flexWrap: "wrap" }}>
            {emp.experiences.map((exp) => (
              <Badge
                key={exp}
                variant={exp === "HRMS" ? "info" : exp === "MSS" ? "okr" : "success"}
                size="sm"
              >
                {exp}
              </Badge>
            ))}
            <Badge variant="neutral" size="sm">
              Scope: {emp.scopeType}
            </Badge>
            {directs.length > 0 && (
              <span
                style={{
                  fontSize: typography.sizes.xs,
                  fontWeight: 600,
                  padding: "2px 8px",
                  borderRadius: radii.full,
                  backgroundColor: colors.indigoSubtle,
                  color: colors.indigoPrimary,
                  ...typography.tabularNums,
                }}
              >
                {directs.length} Direct / {totalSubtree} Subtree
              </span>
            )}
          </div>
        </div>

        {!isCollapsed && directs.length > 0 && (
          <div>{directs.map((child) => renderTreeNode(child, level + 1))}</div>
        )}
      </div>
    );
  };

  const focusedRootEmployee =
    employees.find((e) => e.id === rootFocusId) || employees[0];

  const directoryColumns: Column<SeedEmployee>[] = [
    {
      header: "Staff Member",
      accessor: (emp) => (
        <div>
          <div style={{ fontWeight: 600, color: colors.textPrimary }}>{emp.name}</div>
          <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted }}>
            <span style={{ fontFamily: typography.fontMono }}>{emp.staffId}</span> · {emp.office}
          </div>
        </div>
      ),
    },
    {
      header: "Department & Position",
      accessor: (emp) => (
        <div>
          <div style={{ fontWeight: 600, color: colors.textPrimary }}>{emp.jobTitle}</div>
          <div style={{ fontSize: typography.sizes.xs, color: colors.textSecondary }}>{emp.departmentName}</div>
        </div>
      ),
    },
    {
      header: "Reports To",
      accessor: (emp) => (
        <span style={{ color: colors.textSecondary }}>{emp.managerName || "Board of Directors"}</span>
      ),
    },
    {
      header: "Role & Experiences",
      accessor: (emp) => (
        <div style={{ display: "flex", gap: space[1], flexWrap: "wrap" }}>
          <Badge variant="neutral" size="sm">{emp.architecturalRole}</Badge>
          {emp.experiences.map((ex) => (
            <Badge
              key={ex}
              variant={ex === "HRMS" ? "info" : ex === "MSS" ? "okr" : "success"}
              size="sm"
            >
              {ex}
            </Badge>
          ))}
        </div>
      ),
    },
  ];

  return (
    <div
      className="org-root"
      style={{
        padding: `${space[5]} ${space[6]}`,
        maxWidth: "1360px",
        margin: "0 auto",
        display: "flex",
        flexDirection: "column",
        gap: space[5],
      }}
    >
      <style>{`
        .org-root button:focus-visible,
        .org-root input:focus-visible,
        .org-root select:focus-visible,
        .org-root [role="button"]:focus-visible {
          outline: 2px solid ${colors.borderFocus};
          outline-offset: 2px;
        }
        .org-split {
          display: grid;
          grid-template-columns: 1.65fr 1fr;
          gap: ${space[4]};
          align-items: start;
        }
        .org-inspector {
          position: sticky;
          top: 5rem;
        }
        .org-tree-branch {
          margin-left: ${space[5]};
          padding-left: ${space[4]};
        }
        @media (max-width: 1023px) {
          .org-split {
            grid-template-columns: 1fr;
          }
          .org-inspector {
            position: static;
          }
        }
        @media (max-width: 639px) {
          .org-root {
            padding: 1rem !important;
          }
          .org-tree-branch {
            margin-left: 10px;
            padding-left: 10px;
          }
        }
      `}</style>

      {/* Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: space[3],
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: space[2] }}>
          <Icons.GitBranch size={22} color={colors.indigoAction} />
          <h1
            style={{
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.bold,
              color: colors.textPrimary,
              letterSpacing: "-0.02em",
              margin: 0,
            }}
          >
            Organogram
          </h1>
        </div>

        <div style={{ display: "flex", gap: space[2], flexWrap: "wrap" }}>
          <Button
            variant={viewMode === "tree" ? "primary" : "outline"}
            size="sm"
            onClick={() => setViewMode("tree")}
          >
            Interactive Hierarchy Tree
          </Button>
          <Button
            variant={viewMode === "flowchart" ? "primary" : "outline"}
            size="sm"
            onClick={() => setViewMode("flowchart")}
          >
            Reporting Flowchart
          </Button>
          <Button
            variant={orgDepthLevel === 2 ? "primary" : "outline"}
            size="sm"
            onClick={() => setOrgDepthLevel(orgDepthLevel === 2 ? 3 : 2)}
          >
            {orgDepthLevel === 2 ? "2 Levels (Default)" : "3 Levels (Co → Dept → Team)"}
          </Button>
          <Button
            variant={viewMode === "matrix_table" ? "primary" : "outline"}
            size="sm"
            onClick={() => setViewMode("matrix_table")}
          >
            Role &amp; Experience Directory ({filteredEmployees.length})
          </Button>
        </div>
      </div>

      {/* KPI Strip: Three-Experience & Hierarchy Coverage */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: space[3] }}>
        <MetricCard
          label="Total Seeded Headcount"
          value={`${employees.length} FTEs`}
          subtext={`Across ${SEEDED_DEPARTMENTS.length} departments & 3 hubs`}
          variant="indigo"
          icon={<Icons.Users size={16} />}
        />
        <MetricCard
          label="ESS (Employee Self-Service)"
          value={`${essCount} / ${employees.length}`}
          subtext="Every staff member holds ESS (SELF scope)"
          variant="emerald"
          icon={<Icons.ShieldCheck size={16} />}
        />
        <MetricCard
          label="MSS (Manager Self-Service)"
          value={`${mssCount}`}
          subtext="Division Heads, Dept Heads & Squad Leads"
          variant="indigo"
          icon={<Icons.GitBranch size={16} />}
        />
        <MetricCard
          label="HRMS (Governance & Exec)"
          value={`${hrmsCount}`}
          subtext="Super Admin, HR Manager, HR Officers & Execs"
          variant="peach"
          icon={<Icons.Briefcase size={16} />}
        />
      </div>

      {/* Filter & Navigation Controls Bar */}
      <div
        style={{
          backgroundColor: colors.surface,
          border: `1px solid ${colors.border}`,
          borderRadius: radii.md,
          padding: space[3],
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: space[3],
        }}
      >
        <div style={{ display: "flex", gap: space[2], alignItems: "center", flexWrap: "wrap", flex: "1 1 280px", minWidth: 0 }}>
          <input
            type="text"
            aria-label="Search by name, title, ID, or role"
            placeholder="Search by name, title, ID, or role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              height: "36px",
              flex: "1 1 200px",
              maxWidth: "100%",
              minWidth: 0,
              padding: `0 ${space[3]}`,
              borderRadius: radii.sm,
              border: `1px solid ${colors.border}`,
              fontSize: typography.sizes.sm,
              color: colors.textPrimary,
              backgroundColor: colors.surface,
            }}
          />

          <select
            aria-label="Filter by Department"
            value={selectedDepartment}
            onChange={(e) => setSelectedDepartment(e.target.value)}
            style={{
              height: "36px",
              flex: "1 1 180px",
              maxWidth: "100%",
              minWidth: 0,
              padding: `0 ${space[2]}`,
              borderRadius: radii.sm,
              border: `1px solid ${colors.border}`,
              fontSize: typography.sizes.sm,
              color: colors.textPrimary,
              backgroundColor: colors.surface,
            }}
          >
            <option value="ALL">All 8 Departments ({employees.length})</option>
            {SEEDED_DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} (Head: {d.headName})
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Experience Context"
            value={selectedExperience}
            onChange={(e) => setSelectedExperience(e.target.value as ExperienceContext | "ALL")}
            style={{
              height: "36px",
              flex: "1 1 160px",
              maxWidth: "100%",
              minWidth: 0,
              padding: `0 ${space[2]}`,
              borderRadius: radii.sm,
              border: `1px solid ${colors.border}`,
              fontSize: typography.sizes.sm,
              color: colors.textPrimary,
              backgroundColor: colors.surface,
            }}
          >
            <option value="ALL">All Experience Contexts</option>
            <option value="ESS">ESS Holders ({essCount})</option>
            <option value="MSS">MSS Managers ({mssCount})</option>
            <option value="HRMS">HRMS Governance ({hrmsCount})</option>
          </select>

          {viewMode === "tree" && (
            <select
              aria-label="Focus Subtree Root"
              value={rootFocusId}
              onChange={(e) => setRootFocusId(Number(e.target.value))}
              style={{
                height: "36px",
                flex: "1 1 220px",
                maxWidth: "100%",
                minWidth: 0,
                padding: `0 ${space[2]}`,
                borderRadius: radii.sm,
                border: `1px solid ${colors.indigoAction}`,
                backgroundColor: colors.indigoSubtle,
                color: colors.indigoPrimary,
                fontWeight: 600,
                fontSize: typography.sizes.sm,
              }}
            >
              <option value={1}>Root: Paa Kwesi Barnes (Full Company · 54)</option>
              <option value={14}>Subtree: Sarah Jenkins (Technology Division · 27)</option>
              <option value={15}>Subtree: Kwame Mensah (Finance &amp; Client Ops · 11)</option>
              <option value={3}>Subtree: Jemima Richards (People &amp; Culture · 6)</option>
              <option value={6}>Subtree: Ndapewa Shikongo (Enterprise Advisory · 8)</option>
              <option value={2}>Subtree: Benedicta Agbesi (Cloud &amp; Edge · 12)</option>
              <option value={18}>Subtree: Marcus Chen (FinTech &amp; Payments · 8)</option>
              <option value={11}>Subtree: Priya Nair (Data &amp; AI Platforms · 6)</option>
            </select>
          )}
        </div>

        {viewMode === "tree" && (
          <div style={{ display: "flex", gap: space[2], flexWrap: "wrap" }}>
            <Button variant="outline" size="sm" onClick={expandAll}>
              Expand All Levels
            </Button>
            <Button variant="outline" size="sm" onClick={collapseToDeptHeads}>
              Collapse to Dept Heads
            </Button>
          </div>
        )}
      </div>

      {/* Main Content Split: Tree / Matrix (Left) + Selected Node Inspector (Right) */}
      <div className="org-split">
        {viewMode === "flowchart" ? (
          <div
            style={{
              minWidth: 0,
              backgroundColor: colors.surface,
              border: `1px solid ${colors.border}`,
              borderRadius: radii.md,
              padding: space[4],
              boxShadow: shadows.sm,
            }}
          >
            <div style={{ textAlign: "center", marginBottom: "1rem" }}>
              <div
                style={{
                  display: "inline-block",
                  padding: "0.65rem 1.25rem",
                  borderRadius: radii.md,
                  backgroundColor: colors.indigoPrimary,
                  color: colors.textInverse,
                  fontWeight: 700,
                  fontSize: typography.sizes.sm,
                }}
              >
                Level 1 · Company: Senrab ConsulTech ({employees.length} Active Staff)
              </div>
              <div style={{ width: 2, height: 18, backgroundColor: colors.borderStrong, margin: "0 auto" }} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "0.85rem" }}>
              {SEEDED_DEPARTMENTS.map((dept) => {
                const deptStaff = employees.filter((e) => e.departmentName === dept.name);
                const teams = Array.from(new Set(deptStaff.map((e) => e.teamName)));
                return (
                  <div key={dept.id} style={{ border: `1px solid ${colors.indigoBorder}`, borderTop: `3px solid ${colors.indigoAction}`, borderRadius: radii.md, padding: "0.75rem", backgroundColor: colors.surfaceSubtle }}>
                    <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.indigoAction }}>LEVEL 2 · DEPARTMENT</div>
                    <div style={{ fontSize: typography.sizes.sm, fontWeight: 700, color: colors.textPrimary }}>{dept.name}</div>
                    <div style={{ fontSize: typography.sizes.xs, color: colors.textMuted, marginTop: 2, ...typography.tabularNums }}>
                      Head: {dept.headName} · {deptStaff.length} staff
                    </div>
                    {orgDepthLevel === 3 && (
                      <div style={{ marginTop: 8, paddingTop: 6, borderTop: `1px dashed ${colors.border}`, display: "grid", gap: 4 }}>
                        <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textMuted }}>LEVEL 3 · TEAMS</div>
                        {teams.map((tm) => (
                          <div key={tm} style={{ fontSize: typography.sizes.xs, padding: "3px 8px", borderRadius: radii.sm, backgroundColor: colors.surface, border: `1px solid ${colors.border}` }}>
                            {tm}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === "tree" ? (
          <div
            style={{
              minWidth: 0,
              backgroundColor: colors.surface,
              border: `1px solid ${colors.border}`,
              borderRadius: radii.md,
              padding: space[4],
              boxShadow: shadows.sm,
            }}
          >
            <h2 style={{ fontSize: text.h3.fontSize, fontWeight: 600, color: colors.textPrimary, margin: `0 0 ${space[2]} 0` }}>
              Reporting-Line Hierarchy ({focusedRootEmployee.name})
            </h2>
            {renderTreeNode(focusedRootEmployee, 0)}
          </div>
        ) : (
          <div style={{ minWidth: 0 }}>
            <DataTable<SeedEmployee>
              columns={directoryColumns}
              data={filteredEmployees}
              keyExtractor={(emp) => emp.id}
              selectedKey={selectedPerson?.id}
              onRowClick={(emp) => setSelectedPerson(emp)}
              emptyMessage="No matching staff members."
            />
          </div>
        )}

        {/* Selected Node Detail Inspector Card */}
        {selectedPerson && (() => {
          const directs = childrenMap.get(selectedPerson.id) || [];
          const totalSub = subtreeCountMap.get(selectedPerson.id) || 0;
          const perf = perfByEmpId.get(selectedPerson.id);
          return (
            <div
              className="org-inspector"
              style={{
                minWidth: 0,
                backgroundColor: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: radii.md,
                padding: space[4],
                boxShadow: shadows.sm,
                display: "flex",
                flexDirection: "column",
                gap: space[3],
              }}
            >
              <div style={{ borderBottom: `1px solid ${colors.borderSubtle}`, paddingBottom: space[3] }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: space[2], flexWrap: "wrap" }}>
                  <div>
                    <span style={{ fontSize: typography.sizes.xs, fontFamily: typography.fontMono, color: colors.indigoAction, fontWeight: 700 }}>
                      {selectedPerson.staffId} · Grade {selectedPerson.grade}
                    </span>
                    <h3 style={{ fontSize: text.h2.fontSize, fontWeight: 700, color: colors.textPrimary, margin: "2px 0" }}>
                      {selectedPerson.name}
                    </h3>
                    <div style={{ fontSize: text.body.fontSize, color: colors.textSecondary }}>
                      {selectedPerson.jobTitle}
                    </div>
                  </div>
                  <Badge variant="success" size="sm">{selectedPerson.office}</Badge>
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: space[2], fontSize: typography.sizes.xs, ...typography.tabularNums }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                  <span style={{ color: colors.textMuted }}>Department:</span>
                  <strong style={{ textAlign: "right" }}>{selectedPerson.departmentName}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                  <span style={{ color: colors.textMuted }}>Squad / Team:</span>
                  <strong style={{ textAlign: "right" }}>{selectedPerson.teamName}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                  <span style={{ color: colors.textMuted }}>Solid-Line Manager:</span>
                  <strong style={{ textAlign: "right" }}>{selectedPerson.managerName || "Board of Directors (Root)"}</strong>
                </div>
                {selectedPerson.dottedManagerName && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                    <span style={{ color: colors.textMuted }}>Dotted-Line Matrix Lead:</span>
                    <strong style={{ color: colors.indigoAction, textAlign: "right" }}>{selectedPerson.dottedManagerName}</strong>
                  </div>
                )}
                <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                  <span style={{ color: colors.textMuted }}>Architectural Role:</span>
                  <strong style={{ textAlign: "right" }}>{selectedPerson.architecturalRole}</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                  <span style={{ color: colors.textMuted }}>Assigned Experiences:</span>
                  <strong style={{ textAlign: "right" }}>{selectedPerson.experiences.join(" + ")} (Scope: {selectedPerson.scopeType})</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                  <span style={{ color: colors.textMuted }}>Resolved Reporting Subtree:</span>
                  <strong style={{ textAlign: "right" }}>{directs.length} Direct · {totalSub} Total Reports</strong>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                  <span style={{ color: colors.textMuted }}>Leave Balance (FY2026):</span>
                  <strong style={{ textAlign: "right" }}>
                    {selectedPerson.annualAvailable}d avail / {selectedPerson.annualEntitlement}d ({selectedPerson.annualUsed}d used)
                  </strong>
                </div>
                {perf && (
                  <div style={{ display: "flex", justifyContent: "space-between", gap: space[2] }}>
                    <span style={{ color: colors.textMuted }}>Latest Appraisal ({perf.framework}):</span>
                    <strong style={{ color: colors.emeraldDark, textAlign: "right" }}>
                      {perf.normalizedScore}/100 ({perf.ratingBand})
                    </strong>
                  </div>
                )}
              </div>

              {directs.length > 0 && (
                <div style={{ borderTop: `1px solid ${colors.borderSubtle}`, paddingTop: space[3] }}>
                  <div style={{ fontSize: typography.sizes.xs, fontWeight: 700, color: colors.textMuted, textTransform: "uppercase", marginBottom: space[2] }}>
                    Direct Reports ({directs.length})
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: space[1] }}>
                    {directs.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedPerson(d)}
                        style={{
                          textAlign: "left",
                          padding: "6px 10px",
                          borderRadius: radii.sm,
                          border: `1px solid ${colors.borderSubtle}`,
                          backgroundColor: colors.surfaceSubtle,
                          fontSize: typography.sizes.xs,
                          color: colors.textPrimary,
                          cursor: "pointer",
                          display: "flex",
                          justifyContent: "space-between",
                          gap: space[2],
                        }}
                      >
                        <span>
                          <strong>{d.name}</strong> · {d.jobTitle}
                        </span>
                        <span style={{ color: colors.indigoAction, flexShrink: 0 }}>{d.experiences.join("/")}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </div>
    </div>
  );
}
