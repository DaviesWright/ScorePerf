import React, { useEffect, useRef, useState } from "react";
import { colors, typography, radii, shadows } from "../../design-system/tokens";
import { Badge } from "../../design-system/Badge";
import { Button } from "../../design-system/Button";
import { Icons } from "../../design-system/Icons";
import { ProjectsMiniDashboard } from "./ProjectsMiniDashboard";

export interface ProjectRecord {
  id: number;
  name: string;
  description: string;
  status: string;
}

export type SprintStatus = "Planned" | "Active" | "Completed" | "Blocked";

export interface ProjectSprint {
  id: string;
  projectId: number;
  name: string;
  goal: string;
  owner: string;
  status: SprintStatus;
  startDate: string;
  endDate: string;
  progress: number;
}

const SPRINTS_STORAGE_KEY = "scoreview_project_sprints_v1";

function buildDefaultSprints(projects: ProjectRecord[]): Record<number, ProjectSprint[]> {
  const map: Record<number, ProjectSprint[]> = {};
  projects.forEach((p, idx) => {
    const baseProgress = idx === 0 ? 75 : idx === 1 ? 40 : 85;
    map[p.id] = [
      {
        id: `SPR-${p.id}-1`,
        projectId: p.id,
        name: "Sprint 1 — Discovery & Architecture",
        goal: "Complete stakeholder sign-off, baseline architecture, and delivery plan.",
        owner: "Paa Kwesi Barnes",
        status: "Completed",
        startDate: "2026-10-01",
        endDate: "2026-10-14",
        progress: 100,
      },
      {
        id: `SPR-${p.id}-2`,
        projectId: p.id,
        name: "Sprint 2 — Core Implementation",
        goal: "Build core modules, integration endpoints, and automated verification.",
        owner: "Jemima Richards",
        status: baseProgress >= 85 ? "Active" : "Active",
        startDate: "2026-10-15",
        endDate: "2026-10-31",
        progress: Math.max(10, Math.min(100, baseProgress * 2 - 100)),
      },
    ];
  });
  return map;
}

interface ProjectPortfolioViewProps {
  initialProjects: ProjectRecord[];
}

export const ProjectPortfolioView: React.FC<ProjectPortfolioViewProps> = ({ initialProjects }) => {
  const [projects, setProjects] = useState(initialProjects);
  const [showModal, setShowModal] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("ACTIVE");
  const listRef = useRef<HTMLDivElement>(null);

  const [sprintsByProject, setSprintsByProject] = useState<Record<number, ProjectSprint[]>>(() => {
    const defaults = buildDefaultSprints(initialProjects);
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(SPRINTS_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<number, ProjectSprint[]>;
          return { ...defaults, ...parsed };
        }
      } catch {
        // ignore storage errors
      }
    }
    return defaults;
  });

  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(SPRINTS_STORAGE_KEY, JSON.stringify(sprintsByProject));
      } catch {
        // ignore storage errors
      }
    }
  }, [sprintsByProject]);

  const [activeProject, setActiveProject] = useState<ProjectRecord | null>(null);
  const [editingSprintId, setEditingSprintId] = useState<string | null>(null);
  const [showSprintForm, setShowSprintForm] = useState(false);
  const [sprintName, setSprintName] = useState("");
  const [sprintGoal, setSprintGoal] = useState("");
  const [sprintOwner, setSprintOwner] = useState("Paa Kwesi Barnes");
  const [sprintStatus, setSprintStatus] = useState<SprintStatus>("Planned");
  const [sprintStartDate, setSprintStartDate] = useState("2026-11-01");
  const [sprintEndDate, setSprintEndDate] = useState("2026-11-14");
  const [sprintProgress, setSprintProgress] = useState<number>(0);
  const [sprintNotice, setSprintNotice] = useState<string | null>(null);

  const openSprintsModal = (project: ProjectRecord) => {
    setActiveProject(project);
    setShowSprintForm(false);
    setEditingSprintId(null);
    setSprintNotice(null);
  };

  const startCreateSprint = () => {
    const existing = activeProject ? sprintsByProject[activeProject.id] ?? [] : [];
    setEditingSprintId(null);
    setSprintName(`Sprint ${existing.length + 1}`);
    setSprintGoal("");
    setSprintOwner("Paa Kwesi Barnes");
    setSprintStatus("Planned");
    setSprintStartDate(new Date().toISOString().split("T")[0]);
    const twoWeeks = new Date(Date.now() + 14 * 86400000).toISOString().split("T")[0];
    setSprintEndDate(twoWeeks);
    setSprintProgress(0);
    setShowSprintForm(true);
  };

  const startEditSprint = (s: ProjectSprint) => {
    setEditingSprintId(s.id);
    setSprintName(s.name);
    setSprintGoal(s.goal);
    setSprintOwner(s.owner);
    setSprintStatus(s.status);
    setSprintStartDate(s.startDate);
    setSprintEndDate(s.endDate);
    setSprintProgress(s.progress);
    setShowSprintForm(true);
  };

  const handleSaveSprint = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !sprintName.trim()) return;
    const normalizedProgress = sprintStatus === "Completed" ? 100 : Math.max(0, Math.min(100, Number(sprintProgress) || 0));
    const current = sprintsByProject[activeProject.id] ?? [];
    if (editingSprintId) {
      const updated = current.map((s) =>
        s.id === editingSprintId
          ? {
              ...s,
              name: sprintName.trim(),
              goal: sprintGoal.trim(),
              owner: sprintOwner.trim() || "Unassigned",
              status: sprintStatus,
              startDate: sprintStartDate,
              endDate: sprintEndDate,
              progress: normalizedProgress,
            }
          : s
      );
      setSprintsByProject((prev) => ({ ...prev, [activeProject.id]: updated }));
      setSprintNotice(`Updated "${sprintName.trim()}".`);
    } else {
      const newSprint: ProjectSprint = {
        id: `SPR-${activeProject.id}-${Date.now()}`,
        projectId: activeProject.id,
        name: sprintName.trim(),
        goal: sprintGoal.trim(),
        owner: sprintOwner.trim() || "Unassigned",
        status: sprintStatus,
        startDate: sprintStartDate,
        endDate: sprintEndDate,
        progress: normalizedProgress,
      };
      setSprintsByProject((prev) => ({ ...prev, [activeProject.id]: [...current, newSprint] }));
      setSprintNotice(`Created "${newSprint.name}".`);
    }
    setShowSprintForm(false);
    setEditingSprintId(null);
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) return;

    const nextId = projects.reduce((max, p) => Math.max(max, p.id), 0) + 1;
    const newProject: ProjectRecord = {
      id: nextId,
      name,
      description,
      status,
    };

    setProjects([newProject, ...projects]);
    setSprintsByProject((prev) => ({ ...prev, [nextId]: [] }));
    setShowModal(false);
    setName("");
    setDescription("");
  };

  return (
    <div style={{ padding: "1.75rem 2rem", maxWidth: "1400px", margin: "0 auto" }}>
      {/* Title */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: "1.25rem" }}>
        <div>
          <h1
            style={{
              fontSize: typography.sizes.xl,
              fontWeight: typography.weights.bold,
              color: colors.textPrimary,
              letterSpacing: "-0.02em",
              margin: 0,
            }}
          >
            Client Engagements
          </h1>
        </div>
        <Button variant="primary" size="sm" onClick={() => setShowModal(true)}>
          <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
            <Icons.Plus size={14} />
            <span>New Engagement</span>
          </span>
        </Button>
      </div>

      <ProjectsMiniDashboard projects={projects} onOpenFull={() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })} />

      {/* Projects Grid */}
      <div ref={listRef} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))", gap: "1.25rem" }}>
        {projects.map((p, idx) => {
          const projectSprints = sprintsByProject[p.id] ?? [];
          const progress =
            projectSprints.length > 0
              ? Math.round(projectSprints.reduce((sum, s) => sum + s.progress, 0) / projectSprints.length)
              : idx === 0
                ? 75
                : idx === 1
                  ? 40
                  : 85;
          return (
            <div
              key={p.id}
              style={{
                backgroundColor: colors.surface,
                border: `1px solid ${colors.border}`,
                borderRadius: radii.md,
                padding: "1.25rem",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                transition: "border-color 0.15s ease",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.borderColor = colors.borderStrong)}
              onMouseLeave={(e) => (e.currentTarget.style.borderColor = colors.border)}
            >
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                  <span style={{ fontSize: "11px", fontFamily: typography.fontMono, color: colors.brandBlue, fontWeight: 600 }}>
                    ENG-00{p.id}
                  </span>
                  <Badge variant={p.status === "ACTIVE" ? "success" : "neutral"} size="sm" dot>
                    {p.status}
                  </Badge>
                </div>

                <h3 style={{ fontSize: typography.sizes.base, fontWeight: typography.weights.semibold, color: colors.textPrimary, margin: "0.25rem 0 1rem 0" }}>
                  {p.name}
                </h3>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: colors.textMuted, marginBottom: "0.35rem" }}>
                  <span>Sprint Delivery Progress</span>
                  <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 600 }}>{progress}%</span>
                </div>
                <div style={{ height: "6px", backgroundColor: colors.surfaceSubtle, borderRadius: radii.full, overflow: "hidden", marginBottom: "0.85rem" }}>
                  <div style={{ width: `${progress}%`, height: "100%", backgroundColor: colors.brandBlue, borderRadius: radii.full }} />
                </div>

                <div
                  style={{
                    borderTop: `1px solid ${colors.borderSubtle}`,
                    paddingTop: "0.65rem",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: typography.sizes.xs,
                    color: colors.textMuted,
                  }}
                >
                  <span>Practice: Cloud Architecture</span>
                  <button
                    type="button"
                    onClick={() => openSprintsModal(p)}
                    style={{
                      background: "none",
                      border: "none",
                      padding: 0,
                      color: colors.brandBlue,
                      fontWeight: 600,
                      fontSize: typography.sizes.xs,
                      cursor: "pointer",
                    }}
                  >
                    View Sprints ({projectSprints.length}) →
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* New Engagement Modal */}
      {showModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.45)",
            backdropFilter: "blur(4px)",
            zIndex: 100,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          onClick={() => setShowModal(false)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "520px",
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              boxShadow: shadows.lg,
              border: `1px solid ${colors.border}`,
              overflow: "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: "1.25rem 1.5rem", borderBottom: `1px solid ${colors.border}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ fontSize: typography.sizes.md, fontWeight: typography.weights.bold, color: colors.textPrimary, margin: 0 }}>
                Initiate New Client Engagement
              </h3>
              <button
                onClick={() => setShowModal(false)}
                style={{ background: "none", border: "none", cursor: "pointer", color: colors.textMuted }}
              >
                <Icons.X size={16} />
              </button>
            </div>

            <form onSubmit={handleCreateProject} style={{ padding: "1.5rem" }}>
              <div style={{ marginBottom: "1rem" }}>
                <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.35rem" }}>
                  Engagement Title
                </label>
                <input
                  required
                  type="text"
                  placeholder="e.g. Modern Data Platform Migration"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "0.5rem 0.75rem",
                    borderRadius: radii.md,
                    border: `1px solid ${colors.border}`,
                    fontSize: typography.sizes.sm,
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ marginBottom: "1.5rem" }}>
                <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.35rem" }}>
                  Scope of Work & Client Brief
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Summarize client objectives, deliverables, and team requirements..."
                  style={{
                    width: "100%",
                    padding: "0.5rem 0.75rem",
                    borderRadius: radii.md,
                    border: `1px solid ${colors.border}`,
                    fontSize: typography.sizes.sm,
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
                <Button variant="outline" size="sm" type="button" onClick={() => setShowModal(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" type="submit">
                  Launch Engagement
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Project Sprints Modal (Create & Edit Sprints) */}
      {activeProject && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.45)",
            backdropFilter: "blur(4px)",
            zIndex: 110,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "1rem",
          }}
          onClick={() => setActiveProject(null)}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "760px",
              maxHeight: "90vh",
              overflowY: "auto",
              backgroundColor: colors.surface,
              borderRadius: radii.lg,
              boxShadow: shadows.lg,
              border: `1px solid ${colors.border}`,
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ padding: "1.25rem 1.5rem", borderBottom: `1px solid ${colors.border}`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
              <div>
                <div style={{ fontSize: "11px", fontFamily: typography.fontMono, color: colors.brandBlue, fontWeight: 700 }}>
                  ENG-00{activeProject.id} • SPRINTS
                </div>
                <h3 style={{ fontSize: typography.sizes.md, fontWeight: typography.weights.bold, color: colors.textPrimary, margin: "0.15rem 0 0 0" }}>
                  {activeProject.name}
                </h3>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                {!showSprintForm && (
                  <Button variant="primary" size="sm" type="button" onClick={startCreateSprint}>
                    <span style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                      <Icons.Plus size={14} />
                      <span>New Sprint</span>
                    </span>
                  </Button>
                )}
                <button
                  type="button"
                  aria-label="Close sprints modal"
                  onClick={() => setActiveProject(null)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: colors.textMuted }}
                >
                  <Icons.X size={18} />
                </button>
              </div>
            </div>

            <div style={{ padding: "1.25rem 1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
              {sprintNotice && (
                <div
                  role="status"
                  style={{
                    padding: "0.65rem 0.9rem",
                    backgroundColor: "#ecfdf5",
                    border: "1px solid #a7f3d0",
                    borderRadius: radii.md,
                    color: "#065f46",
                    fontSize: typography.sizes.xs,
                    fontWeight: 600,
                  }}
                >
                  {sprintNotice}
                </div>
              )}

              {showSprintForm && (
                <form
                  onSubmit={handleSaveSprint}
                  style={{
                    padding: "1rem 1.15rem",
                    borderRadius: radii.md,
                    backgroundColor: colors.surfaceSubtle,
                    border: `1px solid ${colors.border}`,
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.85rem",
                  }}
                >
                  <div style={{ fontSize: typography.sizes.sm, fontWeight: 700, color: colors.textPrimary }}>
                    {editingSprintId ? "Edit Sprint" : "Create New Sprint"}
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 180px", gap: "0.75rem" }}>
                    <div>
                      <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.25rem" }}>
                        Sprint Name
                      </label>
                      <input
                        required
                        type="text"
                        value={sprintName}
                        onChange={(e) => setSprintName(e.target.value)}
                        placeholder="e.g. Sprint 3 — UAT & Cutover"
                        style={{ width: "100%", padding: "0.45rem 0.65rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.25rem" }}>
                        Status
                      </label>
                      <select
                        value={sprintStatus}
                        onChange={(e) => setSprintStatus(e.target.value as SprintStatus)}
                        style={{ width: "100%", padding: "0.45rem 0.65rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, backgroundColor: colors.surface }}
                      >
                        <option value="Planned">Planned</option>
                        <option value="Active">Active</option>
                        <option value="Completed">Completed</option>
                        <option value="Blocked">Blocked</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.25rem" }}>
                      Sprint Goal &amp; Deliverables
                    </label>
                    <textarea
                      rows={2}
                      value={sprintGoal}
                      onChange={(e) => setSprintGoal(e.target.value)}
                      placeholder="Key deliverables and acceptance criteria for this sprint..."
                      style={{ width: "100%", padding: "0.45rem 0.65rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, boxSizing: "border-box" }}
                    />
                  </div>

                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: "0.75rem" }}>
                    <div>
                      <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.25rem" }}>
                        Sprint Owner
                      </label>
                      <input
                        type="text"
                        value={sprintOwner}
                        onChange={(e) => setSprintOwner(e.target.value)}
                        style={{ width: "100%", padding: "0.45rem 0.65rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.25rem" }}>
                        Start Date
                      </label>
                      <input
                        type="date"
                        value={sprintStartDate}
                        onChange={(e) => setSprintStartDate(e.target.value)}
                        style={{ width: "100%", padding: "0.45rem 0.65rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.25rem" }}>
                        End Date
                      </label>
                      <input
                        type="date"
                        value={sprintEndDate}
                        onChange={(e) => setSprintEndDate(e.target.value)}
                        style={{ width: "100%", padding: "0.45rem 0.65rem", borderRadius: radii.md, border: `1px solid ${colors.border}`, fontSize: typography.sizes.xs, boxSizing: "border-box" }}
                      />
                    </div>
                    <div>
                      <label style={{ display: "block", fontSize: typography.sizes.xs, fontWeight: 600, color: colors.textMuted, marginBottom: "0.25rem" }}>
                        Progress ({sprintStatus === "Completed" ? 100 : sprintProgress}%)
                      </label>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        disabled={sprintStatus === "Completed"}
                        value={sprintStatus === "Completed" ? 100 : sprintProgress}
                        onChange={(e) => setSprintProgress(Number(e.target.value))}
                        style={{ width: "100%", marginTop: "0.35rem" }}
                      />
                    </div>
                  </div>

                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      onClick={() => {
                        setShowSprintForm(false);
                        setEditingSprintId(null);
                      }}
                    >
                      Cancel
                    </Button>
                    <Button variant="primary" size="sm" type="submit">
                      {editingSprintId ? "Save Sprint" : "Create Sprint"}
                    </Button>
                  </div>
                </form>
              )}

              {(sprintsByProject[activeProject.id] ?? []).length === 0 ? (
                <div style={{ padding: "1.5rem", textAlign: "center", color: colors.textMuted, fontSize: typography.sizes.xs, border: `1px dashed ${colors.border}`, borderRadius: radii.md }}>
                  No sprints created for this project yet. Click <strong>New Sprint</strong> to add one.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {(sprintsByProject[activeProject.id] ?? []).map((s) => (
                    <div
                      key={s.id}
                      style={{
                        padding: "0.9rem 1rem",
                        borderRadius: radii.md,
                        border: `1px solid ${colors.border}`,
                        backgroundColor: colors.surface,
                        display: "flex",
                        flexDirection: "column",
                        gap: "0.5rem",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                          <span style={{ fontWeight: 700, fontSize: typography.sizes.sm, color: colors.textPrimary }}>{s.name}</span>
                          <Badge
                            variant={s.status === "Completed" ? "success" : s.status === "Active" ? "info" : s.status === "Blocked" ? "error" : "neutral"}
                            size="sm"
                          >
                            {s.status}
                          </Badge>
                        </div>
                        <Button variant="outline" size="sm" type="button" onClick={() => startEditSprint(s)}>
                          Edit Sprint
                        </Button>
                      </div>

                      {s.goal && (
                        <p style={{ margin: 0, fontSize: typography.sizes.xs, color: colors.textSecondary }}>{s.goal}</p>
                      )}

                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem", fontSize: "11px", color: colors.textMuted, flexWrap: "wrap" }}>
                        <span>Owner: <strong style={{ color: colors.textPrimary }}>{s.owner}</strong></span>
                        <span>{s.startDate} → {s.endDate}</span>
                        <span style={{ fontWeight: 700, color: colors.brandBlue }}>{s.progress}% Complete</span>
                      </div>
                      <div style={{ height: "5px", backgroundColor: colors.surfaceSubtle, borderRadius: radii.full, overflow: "hidden" }}>
                        <div style={{ width: `${s.progress}%`, height: "100%", backgroundColor: s.status === "Completed" ? colors.emeraldDark : colors.brandBlue, borderRadius: radii.full }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
