"use client";

import React, { useState } from "react";
import {
  calculateKeyResultScore,
  calculateObjectiveScore,
  type KeyResultInput,
  type KrHealthStatus,
  type KrMetricType,
  type ScoredObjectiveInput,
  type ScoreExplainerItem,
} from "@hr-platform/shared";
import { colors, radii, shadows, typography } from "../../design-system/tokens";
import { Button } from "../../design-system/Button";
import { Icons } from "../../design-system/Icons";

const HEALTH_META: Record<KrHealthStatus, { label: string; color: string; bg: string }> = {
  "on-track": { label: "On Track", color: "#059669", bg: "#ecfdf5" },
  "at-risk": { label: "At Risk", color: "#d97706", bg: "#fffbeb" },
  "off-track": { label: "Off Track", color: "#dc2626", bg: "#fef2f2" },
};

export const KrHealthDot: React.FC<{ health: KrHealthStatus; compact?: boolean }> = ({
  health,
  compact = false,
}) => {
  const meta = HEALTH_META[health];
  return (
    <span
      aria-label={meta.label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.35rem",
        padding: compact ? "0.1rem 0.45rem" : "0.15rem 0.55rem",
        borderRadius: radii.full,
        backgroundColor: meta.bg,
        color: meta.color,
        fontSize: "11px",
        fontWeight: 700,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: 7,
          height: 7,
          borderRadius: "50%",
          backgroundColor: meta.color,
          display: "inline-block",
        }}
      />
      <span>{meta.label}</span>
    </span>
  );
};

export const ScoreExplainerBadge: React.FC<{
  score: number;
  title: string;
  breakdown: ScoreExplainerItem[];
}> = ({ score, title, breakdown }) => {
  const [open, setOpen] = useState(false);

  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        title={`Explain ${score}% score`}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "0.3rem",
          padding: "0.2rem 0.6rem",
          borderRadius: radii.full,
          border: `1px solid ${colors.indigoBorder}`,
          backgroundColor: colors.indigoSubtle,
          color: colors.indigoPrimary,
          fontSize: typography.sizes.xs,
          fontWeight: 700,
          cursor: "pointer",
        }}
      >
        <span>{score}%</span>
        <Icons.Info size={12} />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`Score breakdown for ${title}`}
          style={{
            position: "absolute",
            right: 0,
            top: "calc(100% + 6px)",
            zIndex: 60,
            width: 300,
            backgroundColor: colors.surface,
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: radii.md,
            boxShadow: shadows.lg,
            padding: "0.85rem",
            textAlign: "left",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "0.5rem",
              borderBottom: `1px solid ${colors.borderSubtle}`,
              paddingBottom: "0.4rem",
            }}
          >
            <span style={{ fontSize: "12px", fontWeight: 700, color: colors.textPrimary }}>
              Why {score}%?
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close score breakdown"
              style={{ background: "none", border: "none", cursor: "pointer", color: colors.textMuted }}
            >
              <Icons.X size={13} />
            </button>
          </div>
          <div style={{ fontSize: "11px", color: colors.textMuted, marginBottom: "0.5rem" }}>
            {title}
          </div>
          {breakdown.length === 0 ? (
            <div style={{ fontSize: "11px", color: colors.textMuted }}>No scored inputs yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              {breakdown.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "11px",
                    padding: "0.3rem 0.45rem",
                    backgroundColor: colors.surfaceSubtle,
                    borderRadius: radii.sm,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: colors.textPrimary }}>{item.label}</div>
                    {item.detail && (
                      <div style={{ fontSize: "10px", color: colors.textMuted }}>
                        {item.detail} • w={item.weight}
                      </div>
                    )}
                  </div>
                  <span style={{ fontWeight: 700, color: colors.indigoPrimary }}>
                    {item.rawScore}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </span>
  );
};

export const OkrDetailDrawer: React.FC<{
  objective: ScoredObjectiveInput | null;
  onClose: () => void;
  onSaveObjectiveKrs: (objectiveId: string, updatedKrs: KeyResultInput[]) => void;
}> = ({ objective, onClose, onSaveObjectiveKrs }) => {
  const [krs, setKrs] = useState<KeyResultInput[]>(objective?.keyResults ?? []);
  const [newKrTitle, setNewKrTitle] = useState("");
  const [newKrType, setNewKrType] = useState<KrMetricType>("numeric");
  const [newKrTarget, setNewKrTarget] = useState<number>(100);
  const [newKrWeight, setNewKrWeight] = useState<number>(1);

  React.useEffect(() => {
    setKrs(objective?.keyResults ?? []);
  }, [objective]);

  if (!objective) return null;

  const computed = calculateObjectiveScore({ ...objective, keyResults: krs });

  const handleAddKr = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKrTitle.trim()) return;
    const created: KeyResultInput = {
      id: `KR-${Date.now()}`,
      title: newKrTitle.trim(),
      metricType: newKrType,
      target: newKrType === "binary" ? 1 : Number(newKrTarget) || 100,
      actual: 0,
      weight: Math.max(1, Number(newKrWeight) || 1),
    };
    setKrs((prev) => [...prev, created]);
    setNewKrTitle("");
    setNewKrTarget(100);
    setNewKrWeight(1);
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.45)",
        backdropFilter: "blur(3px)",
        zIndex: 120,
        display: "flex",
        justifyContent: "flex-end",
      }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`Manage Key Results for ${objective.title}`}
        style={{
          width: "100%",
          maxWidth: 560,
          height: "100%",
          backgroundColor: colors.surface,
          boxShadow: shadows.lg,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: "1.25rem 1.5rem",
            borderBottom: `1px solid ${colors.border}`,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "1rem",
          }}
        >
          <div>
            <div style={{ fontSize: "11px", fontWeight: 700, color: colors.indigoAction, textTransform: "uppercase" }}>
              Objective Key Results ({krs.length})
            </div>
            <h3 style={{ margin: "0.2rem 0 0.4rem", fontSize: typography.sizes.md, color: colors.textPrimary }}>
              {objective.title}
            </h3>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <KrHealthDot health={computed.health} />
              <ScoreExplainerBadge
                score={computed.score}
                title={objective.title}
                breakdown={computed.breakdown}
              />
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Key Results drawer"
            onClick={onClose}
            style={{ background: "none", border: "none", cursor: "pointer", color: colors.textMuted }}
          >
            <Icons.X size={18} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: "1.25rem 1.5rem", display: "flex", flexDirection: "column", gap: "1rem" }}>
          {krs.map((kr) => {
            const krScore = calculateKeyResultScore(kr);
            return (
              <div
                key={kr.id}
                style={{
                  padding: "0.85rem 1rem",
                  borderRadius: radii.md,
                  border: `1px solid ${colors.border}`,
                  backgroundColor: colors.surfaceSubtle,
                  display: "flex",
                  flexDirection: "column",
                  gap: "0.6rem",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.5rem" }}>
                  <span style={{ fontWeight: 700, fontSize: typography.sizes.xs, color: colors.textPrimary }}>
                    {kr.title}
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <KrHealthDot health={krScore.health} compact />
                    <span style={{ fontSize: "12px", fontWeight: 700, color: colors.indigoPrimary }}>
                      {krScore.score}%
                    </span>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 90px", gap: "0.5rem", fontSize: "11px" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.2rem", color: colors.textMuted }}>
                    Actual ({kr.metricType})
                    <input
                      type="number"
                      step="any"
                      value={kr.actual}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setKrs((prev) =>
                          prev.map((item) => (item.id === kr.id ? { ...item, actual: val } : item)),
                        );
                      }}
                      style={{
                        padding: "0.35rem 0.5rem",
                        borderRadius: radii.sm,
                        border: `1px solid ${colors.border}`,
                        backgroundColor: colors.surface,
                        fontSize: "12px",
                      }}
                    />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.2rem", color: colors.textMuted }}>
                    Target
                    <input
                      type="number"
                      step="any"
                      value={kr.target}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setKrs((prev) =>
                          prev.map((item) => (item.id === kr.id ? { ...item, target: val } : item)),
                        );
                      }}
                      style={{
                        padding: "0.35rem 0.5rem",
                        borderRadius: radii.sm,
                        border: `1px solid ${colors.border}`,
                        backgroundColor: colors.surface,
                        fontSize: "12px",
                      }}
                    />
                  </label>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.2rem", color: colors.textMuted }}>
                    Weight
                    <input
                      type="number"
                      min={1}
                      value={kr.weight}
                      onChange={(e) => {
                        const val = Math.max(1, Number(e.target.value) || 1);
                        setKrs((prev) =>
                          prev.map((item) => (item.id === kr.id ? { ...item, weight: val } : item)),
                        );
                      }}
                      style={{
                        padding: "0.35rem 0.5rem",
                        borderRadius: radii.sm,
                        border: `1px solid ${colors.border}`,
                        backgroundColor: colors.surface,
                        fontSize: "12px",
                      }}
                    />
                  </label>
                </div>
              </div>
            );
          })}

          <form
            onSubmit={handleAddKr}
            style={{
              padding: "0.9rem 1rem",
              borderRadius: radii.md,
              border: `1px dashed ${colors.borderStrong}`,
              display: "flex",
              flexDirection: "column",
              gap: "0.6rem",
            }}
          >
            <div style={{ fontSize: "12px", fontWeight: 700, color: colors.textPrimary }}>
              + Add Key Result
            </div>
            <input
              type="text"
              required
              placeholder="Key Result title (e.g. Reduce onboarding to 5 days)"
              value={newKrTitle}
              onChange={(e) => setNewKrTitle(e.target.value)}
              style={{
                padding: "0.4rem 0.6rem",
                borderRadius: radii.sm,
                border: `1px solid ${colors.border}`,
                fontSize: "12px",
              }}
            />
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 80px", gap: "0.5rem" }}>
              <select
                value={newKrType}
                onChange={(e) => setNewKrType(e.target.value as KrMetricType)}
                style={{
                  padding: "0.4rem",
                  borderRadius: radii.sm,
                  border: `1px solid ${colors.border}`,
                  fontSize: "12px",
                }}
              >
                <option value="numeric">Numeric</option>
                <option value="percentage">Percentage (%)</option>
                <option value="milestone">Milestone</option>
                <option value="binary">Binary (0/1)</option>
              </select>
              <input
                type="number"
                placeholder="Target"
                value={newKrTarget}
                onChange={(e) => setNewKrTarget(Number(e.target.value))}
                disabled={newKrType === "binary"}
                style={{
                  padding: "0.4rem",
                  borderRadius: radii.sm,
                  border: `1px solid ${colors.border}`,
                  fontSize: "12px",
                }}
              />
              <input
                type="number"
                min={1}
                placeholder="Wt"
                value={newKrWeight}
                onChange={(e) => setNewKrWeight(Number(e.target.value))}
                style={{
                  padding: "0.4rem",
                  borderRadius: radii.sm,
                  border: `1px solid ${colors.border}`,
                  fontSize: "12px",
                }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <Button type="submit" variant="outline" size="sm">
                Add Key Result
              </Button>
            </div>
          </form>
        </div>

        <div
          style={{
            padding: "1rem 1.5rem",
            borderTop: `1px solid ${colors.border}`,
            display: "flex",
            justifyContent: "flex-end",
            gap: "0.6rem",
            backgroundColor: colors.surface,
          }}
        >
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => {
              onSaveObjectiveKrs(objective.id, krs);
              onClose();
            }}
          >
            Save Key Results
          </Button>
        </div>
      </div>
    </div>
  );
};
