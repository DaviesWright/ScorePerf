import React from "react";
import { colors, typography, radii, shadows, transitions, focusRing, space } from "./tokens";

export interface Column<T> {
  header: string;
  accessor?: keyof T | ((row: T) => React.ReactNode);
  width?: string;
  align?: "left" | "center" | "right";
  /** Optional sort value extractor; enables column header sorting when provided. */
  sortValue?: (row: T) => string | number;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (row: T, index: number) => string | number;
  onRowClick?: (row: T) => void;
  emptyMessage?: string;
  density?: "compact" | "normal";
  /** Highlights the matching row as selected. */
  selectedKey?: string | number | null;
  /** Pins table header row during vertical scroll. */
  stickyHeader?: boolean;
  /** Optional loading state. */
  loading?: boolean;
  /** Optional error state message. */
  error?: string | null;
}

export function DataTable<T>({
  columns,
  data,
  keyExtractor,
  onRowClick,
  emptyMessage = "No records found.",
  density = "normal",
  selectedKey = null,
  stickyHeader = false,
  loading = false,
  error = null,
}: DataTableProps<T>) {
  const [hoveredKey, setHoveredKey] = React.useState<string | number | null>(null);
  const [focusedKey, setFocusedKey] = React.useState<string | number | null>(null);
  const [sortState, setSortState] = React.useState<{ colIdx: number; dir: "asc" | "desc" } | null>(null);

  const cellPadding = density === "compact" ? `${space[2]} ${space[3]}` : `${space[3]} ${space[4]}`;
  const headerPadding = density === "compact" ? `${space[2]} ${space[3]}` : `${space[3]} ${space[4]}`;

  const displayData = React.useMemo(() => {
    if (!sortState) return data;
    const col = columns[sortState.colIdx];
    if (!col?.sortValue) return data;
    const getter = col.sortValue;
    return [...data].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (typeof av === "number" && typeof bv === "number") {
        return sortState.dir === "asc" ? av - bv : bv - av;
      }
      const cmp = String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" });
      return sortState.dir === "asc" ? cmp : -cmp;
    });
  }, [data, columns, sortState]);

  const toggleSort = (colIdx: number) => {
    if (!columns[colIdx]?.sortValue) return;
    setSortState((prev) => {
      if (!prev || prev.colIdx !== colIdx) return { colIdx, dir: "asc" };
      if (prev.dir === "asc") return { colIdx, dir: "desc" };
      return null;
    });
  };

  return (
    <div
      style={{
        width: "100%",
        overflowX: stickyHeader ? "clip" : "auto",
        border: `1px solid ${colors.border}`,
        borderRadius: radii.lg,
        backgroundColor: colors.surface,
        boxShadow: shadows.xs,
      }}
    >
      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          textAlign: "left",
          fontSize: typography.sizes.sm,
          fontFamily: typography.fontFamily,
        }}
      >
        <thead>
          <tr
            style={{
              backgroundColor: colors.surfaceSubtle,
              borderBottom: `1px solid ${colors.border}`,
            }}
          >
            {columns.map((col, idx) => {
              const isSortable = Boolean(col.sortValue);
              const isSorted = sortState?.colIdx === idx;
              const ariaSort = isSortable
                ? isSorted
                  ? sortState?.dir === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
                : undefined;

              return (
                <th
                  key={idx}
                  scope="col"
                  aria-sort={ariaSort}
                  style={{
                    padding: headerPadding,
                    fontSize: typography.sizes.xs,
                    fontWeight: typography.weights.semibold,
                    color: isSorted ? colors.textPrimary : colors.textMuted,
                    backgroundColor: colors.surfaceSubtle,
                    width: col.width,
                    textAlign: col.align || "left",
                    lineHeight: 1.4,
                    whiteSpace: "nowrap",
                    position: stickyHeader ? "sticky" : undefined,
                    top: stickyHeader ? 0 : undefined,
                    zIndex: stickyHeader ? 2 : undefined,
                  }}
                >
                  {isSortable ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(idx)}
                      style={{
                        background: "none",
                        border: "none",
                        padding: 0,
                        margin: 0,
                        font: "inherit",
                        color: "inherit",
                        cursor: "pointer",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: space[1],
                      }}
                    >
                      <span>{col.header}</span>
                      <span aria-hidden="true" style={{ fontSize: typography.sizes.xs }}>
                        {isSorted ? (sortState?.dir === "asc" ? "↑" : "↓") : "↕"}
                      </span>
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {error ? (
            <tr>
              <td
                colSpan={columns.length}
                role="alert"
                style={{
                  padding: `${space[6]} ${space[4]}`,
                  textAlign: "center",
                  color: colors.error,
                  backgroundColor: colors.errorBg,
                  fontSize: typography.sizes.sm,
                }}
              >
                {error}
              </td>
            </tr>
          ) : loading ? (
            <tr>
              <td
                colSpan={columns.length}
                style={{
                  padding: `${space[6]} ${space[4]}`,
                  textAlign: "center",
                  color: colors.textMuted,
                  fontSize: typography.sizes.sm,
                }}
              >
                Loading records…
              </td>
            </tr>
          ) : displayData.length === 0 ? (
            <tr>
              <td
                colSpan={columns.length}
                style={{
                  padding: `${space[7]} ${space[4]}`,
                  textAlign: "center",
                  color: colors.textMuted,
                  fontSize: typography.sizes.sm,
                }}
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            displayData.map((row, rowIdx) => {
              const rowKey = keyExtractor(row, rowIdx);
              const isClickable = Boolean(onRowClick);
              const isSelected = selectedKey !== null && selectedKey === rowKey;
              const isHovered = hoveredKey === rowKey;
              const isFocused = focusedKey === rowKey;

              return (
                <tr
                  key={rowKey}
                  onClick={() => onRowClick?.(row)}
                  tabIndex={isClickable ? 0 : undefined}
                  aria-selected={isSelected ? true : undefined}
                  onMouseEnter={() => isClickable && setHoveredKey(rowKey)}
                  onMouseLeave={() => isClickable && setHoveredKey((k) => (k === rowKey ? null : k))}
                  onFocus={() => isClickable && setFocusedKey(rowKey)}
                  onBlur={() => isClickable && setFocusedKey((k) => (k === rowKey ? null : k))}
                  onKeyDown={
                    onRowClick
                      ? (e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            onRowClick(row);
                          }
                        }
                      : undefined
                  }
                  style={{
                    borderBottom: rowIdx === displayData.length - 1 ? "none" : `1px solid ${colors.borderSubtle}`,
                    cursor: isClickable ? "pointer" : "default",
                    transition: transitions.fast,
                    backgroundColor: isSelected
                      ? colors.indigoSubtle
                      : isClickable && isHovered
                        ? colors.surfaceHover
                        : colors.surface,
                    boxShadow: isClickable && isFocused ? `inset ${focusRing}` : undefined,
                    outline: "none",
                  }}
                >
                  {columns.map((col, colIdx) => {
                    let content: React.ReactNode = null;
                    if (typeof col.accessor === "function") {
                      content = col.accessor(row);
                    } else if (col.accessor) {
                      content = row[col.accessor] as unknown as React.ReactNode;
                    }
                    return (
                      <td
                        key={colIdx}
                        style={{
                          padding: cellPadding,
                          fontSize: typography.sizes.sm,
                          color: isSelected ? colors.textPrimary : colors.textSecondary,
                          textAlign: col.align || "left",
                          verticalAlign: "middle",
                          ...typography.tabularNums,
                        }}
                      >
                        {content}
                      </td>
                    );
                  })}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
