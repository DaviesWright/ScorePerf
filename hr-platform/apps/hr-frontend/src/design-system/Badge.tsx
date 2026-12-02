import React from "react";
import { colors, typography, radii, frameworkBadgeText, space } from "./tokens";

export type BadgeVariant =
  | "neutral"
  | "success"
  | "warning"
  | "error"
  | "info"
  | "okr"
  | "mbo"
  | "bsc";

/** Maps a cycle framework code to its badge variant so the colour always matches the label. */
export const frameworkVariant = (code?: string | null): BadgeVariant => {
  const c = (code || "BSC").toUpperCase();
  return c === "OKR" ? "okr" : c === "MBO" ? "mbo" : "bsc";
};

export interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: "sm" | "md";
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = "neutral",
  size = "md",
  dot = false,
}) => {
  const variantStyles: Record<BadgeVariant, { bg: string; text: string; border: string; dotColor: string }> = {
    neutral: { bg: colors.surfaceSubtle, text: colors.textSecondary, border: colors.border, dotColor: colors.textMuted },
    success: { bg: colors.successBg, text: colors.success, border: colors.successBorder, dotColor: colors.success },
    warning: { bg: colors.warningBg, text: colors.peachDark, border: colors.warningBorder, dotColor: colors.peachDark },
    error: { bg: colors.errorBg, text: colors.error, border: colors.errorBorder, dotColor: colors.error },
    info: { bg: colors.infoBg, text: colors.info, border: colors.infoBorder, dotColor: colors.info },
    okr: { bg: colors.frameworkOkrBg, text: colors.frameworkOkr, border: colors.frameworkOkrBorder, dotColor: colors.frameworkOkr },
    mbo: { bg: colors.frameworkMboBg, text: colors.frameworkMbo, border: colors.frameworkMboBorder, dotColor: colors.frameworkMbo },
    bsc: { bg: colors.frameworkBscBg, text: colors.frameworkBsc, border: colors.frameworkBscBorder, dotColor: colors.frameworkBsc },
  };

  const style = variantStyles[variant] ?? variantStyles.neutral;
  const isFramework = variant === "bsc" || variant === "okr" || variant === "mbo";

  // Framework badges (BSC / OKR / MBO) render identically on every surface regardless of size (§2.3, FR-DS-004).
  const geometry: React.CSSProperties = isFramework
    ? {
        borderRadius: radii.sm,
        padding: `2px ${space[2]}`,
        ...frameworkBadgeText,
        lineHeight: 1.4,
      }
    : {
        borderRadius: radii.sm,
        padding: size === "sm" ? `2px ${space[2]}` : `${space[1]} 10px`,
        fontSize: size === "sm" ? typography.sizes.xs : "0.8125rem",
        fontWeight: typography.weights.medium,
        lineHeight: 1.4,
      };

  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        backgroundColor: style.bg,
        color: style.text,
        border: `1px solid ${style.border}`,
        whiteSpace: "nowrap",
        ...typography.tabularNums,
        ...geometry,
      }}
    >
      {dot && (
        <span
          aria-hidden="true"
          style={{
            width: "5px",
            height: "5px",
            borderRadius: "50%",
            backgroundColor: style.dotColor,
            flexShrink: 0,
          }}
        />
      )}
      {children}
    </span>
  );
};
