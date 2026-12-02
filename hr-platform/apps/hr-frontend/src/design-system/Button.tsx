import React from "react";
import { colors, typography, radii, transitions, shadows, focusRing, space } from "./tokens";

export type ButtonVariant = "primary" | "secondary" | "outline" | "ghost" | "destructive";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: React.ReactNode;
  iconPosition?: "left" | "right";
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = "secondary",
  size = "md",
  icon,
  iconPosition = "left",
  fullWidth = false,
  disabled,
  style,
  onMouseEnter,
  onMouseLeave,
  onMouseDown,
  onMouseUp,
  onFocus,
  onBlur,
  ...props
}) => {
  const [hovered, setHovered] = React.useState(false);
  const [active, setActive] = React.useState(false);
  const [focused, setFocused] = React.useState(false);

  const isHovered = hovered && !disabled;
  const isActive = active && !disabled;

  const getVariantStyles = (): React.CSSProperties => {
    switch (variant) {
      case "primary":
        return {
          backgroundColor: isHovered ? "#34322e" : colors.textPrimary,
          color: colors.textInverse,
          border: `1px solid ${colors.textPrimary}`,
          boxShadow: focused && !disabled ? focusRing : shadows.xs,
        };
      case "secondary":
        return {
          backgroundColor: isHovered ? colors.surfaceSubtle : colors.surface,
          color: colors.textPrimary,
          border: `1px solid ${colors.borderStrong}`,
          boxShadow: focused && !disabled ? focusRing : shadows.xs,
        };
      case "outline":
        return {
          backgroundColor: isHovered ? colors.indigoSubtle : "transparent",
          color: colors.indigoAccent,
          border: `1px solid ${isHovered ? colors.indigoAccent : colors.indigoBorder}`,
          boxShadow: focused && !disabled ? focusRing : "none",
        };
      case "ghost":
        return {
          backgroundColor: isHovered ? colors.surfaceSubtle : "transparent",
          color: isHovered ? colors.textPrimary : colors.textSecondary,
          border: "1px solid transparent",
          boxShadow: focused && !disabled ? focusRing : "none",
        };
      case "destructive":
        return {
          backgroundColor: isHovered ? "#991b1b" : colors.error,
          color: colors.textInverse,
          border: `1px solid ${colors.error}`,
          boxShadow: focused && !disabled ? focusRing : shadows.xs,
        };
    }
  };

  const getSizeStyles = (): React.CSSProperties => {
    switch (size) {
      case "sm":
        return {
          minHeight: "32px",
          padding: `${space[1]} ${space[3]}`,
          fontSize: typography.sizes.xs,
        };
      case "md":
        return {
          minHeight: "36px",
          padding: `${space[2]} ${space[4]}`,
          fontSize: typography.sizes.sm,
        };
      case "lg":
        return {
          minHeight: "42px",
          padding: `${space[2]} ${space[5]}`,
          fontSize: typography.sizes.md,
        };
    }
  };

  const vStyles = getVariantStyles();
  const sStyles = getSizeStyles();

  return (
    <button
      {...props}
      disabled={disabled}
      onMouseEnter={(e) => {
        if (!disabled) setHovered(true);
        onMouseEnter?.(e);
      }}
      onMouseLeave={(e) => {
        setHovered(false);
        setActive(false);
        onMouseLeave?.(e);
      }}
      onMouseDown={(e) => {
        if (!disabled) setActive(true);
        onMouseDown?.(e);
      }}
      onMouseUp={(e) => {
        setActive(false);
        onMouseUp?.(e);
      }}
      onFocus={(e) => {
        if (!disabled) setFocused(true);
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        setActive(false);
        onBlur?.(e);
      }}
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: space[2],
        borderRadius: radii.md,
        fontWeight: typography.weights.medium,
        fontFamily: typography.fontFamily,
        lineHeight: 1.25,
        whiteSpace: "nowrap",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.55 : 1,
        transform: isActive ? "scale(0.98)" : "scale(1)",
        transition: `${transitions.default}, transform 120ms cubic-bezier(0.22, 1, 0.36, 1)`,
        outline: "none",
        width: fullWidth ? "100%" : "auto",
        ...vStyles,
        ...sStyles,
        ...style,
      }}
    >
      {icon && iconPosition === "left" && (
        <span aria-hidden="true" style={{ display: "flex", alignItems: "center" }}>
          {icon}
        </span>
      )}
      {children}
      {icon && iconPosition === "right" && (
        <span aria-hidden="true" style={{ display: "flex", alignItems: "center" }}>
          {icon}
        </span>
      )}
    </button>
  );
};
