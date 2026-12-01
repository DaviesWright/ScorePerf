import React from "react";
import { colors, typography, radii, shadows, transitions, focusRing, space } from "./tokens";

export type MetricCardVariant = "indigo" | "emerald" | "peach" | "blue" | "purple" | "cyan" | "rose" | "neutral";

export interface MetricCardProps {
  label: string;
  value: string | number;
  subtext?: string;
  badge?: React.ReactNode;
  icon?: React.ReactNode;
  variant?: MetricCardVariant;
  onClick?: () => void;
  /** Highlights the card as the active drill-down. */
  selected?: boolean;
  trend?: {
    value: string;
    isPositive?: boolean;
  };
}

// Restrained ledger top-rule accents; surfaces remain flat #ffffff across all variants.
const VARIANT_ACCENT: Record<MetricCardVariant, string> = {
  indigo: colors.indigoAccent,
  emerald: colors.emeraldDark,
  peach: colors.frameworkMbo,
  blue: colors.frameworkBsc,
  purple: colors.indigoMedium,
  cyan: colors.frameworkBscAccent,
  rose: colors.error,
  neutral: colors.borderStrong,
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  subtext,
  badge,
  icon,
  variant = "neutral",
  onClick,
  selected = false,
  trend,
}) => {
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const accent = VARIANT_ACCENT[variant] ?? VARIANT_ACCENT.neutral;
  const isInteractive = Boolean(onClick);

  const cardShadow =
    isInteractive && focused
      ? focusRing
      : isInteractive && hovered
        ? shadows.sm
        : shadows.xs;

  return (
    <div
      onClick={onClick}
      role={isInteractive ? "button" : undefined}
      tabIndex={isInteractive ? 0 : undefined}
      aria-pressed={isInteractive ? selected : undefined}
      onMouseEnter={() => isInteractive && setHovered(true)}
      onMouseLeave={() => isInteractive && setHovered(false)}
      onFocus={() => isInteractive && setFocused(true)}
      onBlur={() => isInteractive && setFocused(false)}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      style={{
        backgroundColor: selected
          ? colors.indigoSubtle
          : isInteractive && hovered
            ? colors.surfaceHover
            : colors.surface,
        border: `1px solid ${selected || (isInteractive && focused) ? colors.borderFocus : isInteractive && hovered ? colors.borderStrong : colors.border}`,
        borderTop: `3px solid ${selected ? colors.borderFocus : accent}`,
        borderRadius: radii.lg,
        padding: `${space[4]} ${space[5]}`,
        cursor: isInteractive ? "pointer" : "default",
        transition: transitions.default,
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        boxShadow: cardShadow,
        outline: "none",
        position: "relative",
        minWidth: "200px",
        overflow: "visible",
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
        <div style={{ display: "flex", alignItems: "center", gap: space[2], minWidth: 0 }}>
          {icon && (
            <div
              aria-hidden="true"
              style={{
                width: "28px",
                height: "28px",
                flexShrink: 0,
                borderRadius: radii.sm,
                backgroundColor: colors.surfaceSubtle,
                color: colors.textSecondary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {icon}
            </div>
          )}
          <span
            style={{
              fontSize: typography.sizes.xs,
              fontWeight: typography.weights.medium,
              color: colors.textMuted,
              lineHeight: 1.4,
              wordBreak: "break-word",
            }}
          >
            {label}
          </span>
        </div>
        {badge && <div style={{ flexShrink: 0 }}>{badge}</div>}
      </div>

      <div style={{ display: "flex", alignItems: "baseline", gap: space[2], marginBottom: space[1] }}>
        <span
          style={{
            fontSize: typography.sizes.xxl,
            fontWeight: typography.weights.semibold,
            color: colors.textPrimary,
            ...typography.tabularNums,
            letterSpacing: "-0.01em",
            lineHeight: 1.15,
          }}
        >
          {value}
        </span>
        {trend && (
          <span
            style={{
              fontSize: typography.sizes.xs,
              fontWeight: typography.weights.semibold,
              ...typography.tabularNums,
              color: trend.isPositive ? colors.success : colors.error,
            }}
          >
            {trend.value}
          </span>
        )}
      </div>

      {subtext && (
        <span
          style={{
            fontSize: typography.sizes.xs,
            color: colors.textMuted,
            lineHeight: 1.45,
          }}
        >
          {subtext}
        </span>
      )}
    </div>
  );
};
