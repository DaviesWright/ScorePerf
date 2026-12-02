export type ProjectStatus = "not_started" | "on_track" | "at_risk" | "off_track" | "complete";
export type DeliverableStatus = "not_started" | "in_progress" | "done" | "blocked" | "cancelled";
export type AssignmentRole = "responsible" | "contributor" | "reviewer";

export interface DeliverableForCompletion {
  status: DeliverableStatus;
  completionPct: number;
  isArchived?: boolean;
}

export interface DeliverableGoalLinkInput {
  deliverableId: number;
  contributionWeight: number | null;
}

const DEFAULT_COMPLETION_BY_STATUS: Record<DeliverableStatus, number> = {
  not_started: 0,
  in_progress: 50,
  done: 100,
  blocked: 0,
  cancelled: 0,
};

/**
 * Maps an external deliverable status and optional explicit percentage to a 0-100 completion value.
 * Preserves the last known completion value when a deliverable is marked "blocked".
 */
export function mapDeliverableCompletion(
  status: DeliverableStatus,
  sourcePct?: number | null,
  previousPct?: number | null,
): number {
  if (typeof sourcePct === "number" && Number.isFinite(sourcePct)) {
    return Math.max(0, Math.min(100, Math.round(sourcePct * 100) / 100));
  }
  if (status === "blocked") {
    return typeof previousPct === "number" && Number.isFinite(previousPct)
      ? Math.max(0, Math.min(100, previousPct))
      : 0;
  }
  return DEFAULT_COMPLETION_BY_STATUS[status];
}

/**
 * Computes project completion as Done / active deliverables (excluding Cancelled and Archived).
 * Returns null when a project has zero eligible deliverables so UI renders "Not set" instead of 0%.
 */
export function computeProjectCompletion(deliverables: readonly DeliverableForCompletion[]): number | null {
  const eligible = deliverables.filter((d) => !d.isArchived && d.status !== "cancelled");
  if (eligible.length === 0) return null;
  const doneCount = eligible.filter((d) => d.status === "done").length;
  return Math.round((doneCount / eligible.length) * 100);
}

/**
 * Computes a derived KR score (0-100) from linked deliverables using contribution weights.
 * Throws if weights are specified and do not sum to 100% (within 0.01 tolerance).
 */
export function computeDeliverableDerivedKrScore(
  links: readonly DeliverableGoalLinkInput[],
  deliverableCompletionById: ReadonlyMap<number, number>,
): { score: number | null; weightsValid: boolean; totalWeight: number } {
  if (links.length === 0) {
    return { score: null, weightsValid: true, totalWeight: 0 };
  }
  const hasExplicitWeights = links.some((l) => l.contributionWeight !== null && l.contributionWeight !== undefined);
  if (!hasExplicitWeights) {
    const sum = links.reduce((acc, l) => acc + (deliverableCompletionById.get(l.deliverableId) ?? 0), 0);
    return { score: Math.round((sum / links.length) * 100) / 100, weightsValid: true, totalWeight: 100 };
  }
  const totalWeight = links.reduce((acc, l) => acc + (l.contributionWeight ?? 0), 0);
  const weightsValid = Math.abs(totalWeight - 100) <= 0.01;
  if (!weightsValid) {
    return { score: null, weightsValid: false, totalWeight: Math.round(totalWeight * 100) / 100 };
  }
  const weighted = links.reduce((acc, l) => {
    const pct = deliverableCompletionById.get(l.deliverableId) ?? 0;
    return acc + pct * ((l.contributionWeight ?? 0) / 100);
  }, 0);
  return { score: Math.round(weighted * 100) / 100, weightsValid: true, totalWeight: 100 };
}

/**
 * Returns true when the last successful sync is missing or older than the configured interval.
 */
export function isSyncStale(lastSyncAt: string | Date | null | undefined, intervalHours: number, now: Date = new Date()): boolean {
  if (!lastSyncAt) return true;
  const ts = typeof lastSyncAt === "string" ? Date.parse(lastSyncAt) : lastSyncAt.getTime();
  if (!Number.isFinite(ts)) return true;
  const maxAgeMs = Math.max(1, intervalHours) * 60 * 60 * 1000;
  return now.getTime() - ts > maxAgeMs;
}
