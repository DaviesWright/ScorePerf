// ============================================================================
// ScoReviwHR — BUILD Document §4 Scoring Engine & Phase 1 Domain Types
// Pure TypeScript (zero DB or I/O dependencies).
// Implements:
//   - FR-OKR-01..05 (multi-KR objectives, metric types, configurable weights)
//   - FR-CI-01..07  (check-in linkage, task cadence accrual, audit evidence)
//   - §4.1..4.3    (Metric, Task, Project, Engagement -> KR -> Objective -> Appraisal)
//   - FR-UX-16     (Score explainer breakdown)
// ============================================================================

export type KrMetricType = "numeric" | "percentage" | "milestone" | "binary";
export type KrHealthStatus = "on-track" | "at-risk" | "off-track";
export type TaskCadence = "daily" | "weekly" | "sprint";
export type CheckInTemplateType = "1:1" | "feedback" | "task_review";
export type EvidenceSourceType =
  | "checkin"
  | "task"
  | "deliverable"
  | "engagement"
  | "sprint"
  | "course";

export interface ScoreExplainerItem {
  label: string;
  sourceType: "metric" | "task" | "project" | "engagement" | "kr" | "objective";
  rawScore: number;
  weight: number;
  weightedContribution: number;
  detail?: string;
}

export interface KeyResultStreams {
  metric?: {
    actual: number;
    target: number;
    lowerIsBetter?: boolean;
    weight?: number;
  };
  task?: {
    completedTasks: number;
    plannedTasks: number;
    cadence?: TaskCadence;
    weight?: number;
  };
  project?: {
    deliverableScores: number[]; // 0..100 each
    weight?: number;
  };
  engagement?: {
    engagementScores: number[]; // 0..100 each
    weight?: number;
  };
}

export interface KeyResultInput {
  id: string;
  title: string;
  metricType: KrMetricType;
  target: number;
  actual: number;
  lowerIsBetter?: boolean;
  weight: number; // relative weight within objective (default 1)
  /** Optional Task Contribution Weight (0..100) override for Q1/Q2 two-tier scoring. */
  taskWeightPct?: number;
  streams?: KeyResultStreams;
}

export interface KeyResultScoreResult {
  id: string;
  title: string;
  score: number; // 0..100
  weight: number;
  health: KrHealthStatus;
  breakdown: ScoreExplainerItem[];
}

export interface ScoredObjectiveInput {
  id: string;
  title: string;
  weight: number; // relative or % weight within appraisal
  period?: string;
  /** Effective Task Contribution Weight (0..100) for KRs under this Objective (Q1). */
  taskWeightPct?: number;
  keyResults: KeyResultInput[];
}

export interface ObjectiveScoreResult {
  id: string;
  title: string;
  score: number; // 0..100
  weight: number;
  health: KrHealthStatus;
  keyResults: KeyResultScoreResult[];
  breakdown: ScoreExplainerItem[];
}

export interface AppraisalScoreResult {
  score: number; // 0..100
  objectives: ObjectiveScoreResult[];
  breakdown: ScoreExplainerItem[];
}

export interface CheckInEntry {
  id: string;
  participantName: string;
  reviewerName: string;
  date: string;
  template: CheckInTemplateType;
  notes: string;
  actionItems?: string[];
  linkedKrIds: string[];
  includeInAppraisal: boolean;
  metricUpdate?: {
    krId: string;
    newActual: number;
  };
}

export interface PerformanceEvidenceEntry {
  id: string;
  employeeId: string;
  cycleId: string;
  sourceType: EvidenceSourceType;
  sourceId: string;
  krId: string;
  krTitle?: string;
  actor: string;
  summary: string;
  weightApplied: number;
  contribution: number;
  timestamp: string;
}

function round2(n: number): number {
  return Number(n.toFixed(2));
}

export function clamp100(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, n));
}

/**
 * §4.2 Metric Score = min(100, (actual / target) * 100)
 * Supports inverse metrics (e.g. "Reduce onboarding to 5 days" where actual 6 -> 5/6 * 100 = 83.33).
 */
export function calculateMetricScore(
  actual: number,
  target: number,
  lowerIsBetter = false,
): number {
  if (lowerIsBetter) {
    if (actual <= 0) return 100;
    if (target <= 0) return actual <= target ? 100 : 0;
    return round2(clamp100((target / actual) * 100));
  }
  if (target <= 0) return actual >= target ? 100 : 0;
  return round2(clamp100((actual / target) * 100));
}

/**
 * §4.2 Task Accrual Score = min(100, (completedTasks / plannedTasks) * 100)
 */
export function calculateTaskAccrualScore(
  completedTasks: number,
  plannedTasks: number,
): number {
  if (plannedTasks <= 0) return 0;
  return round2(clamp100((completedTasks / plannedTasks) * 100));
}

export function getKrHealth(score: number): KrHealthStatus {
  if (score >= 75) return "on-track";
  if (score >= 50) return "at-risk";
  return "off-track";
}

/**
 * Resolves effective Task Contribution Weight (0..100):
 * Objective override (Q1) > period default > 30% fallback.
 */
export function resolveEffectiveTaskWeight(opts: {
  objectiveOverridePct?: number | null;
  periodDefaultPct?: number | null;
}): number {
  if (opts.objectiveOverridePct !== undefined && opts.objectiveOverridePct !== null) {
    return round2(clamp100(opts.objectiveOverridePct));
  }
  if (opts.periodDefaultPct !== undefined && opts.periodDefaultPct !== null) {
    return round2(clamp100(opts.periodDefaultPct));
  }
  return 30;
}

/**
 * §4.2 KR Score:
 * - When `taskWeightPct` is provided (Q1/Q2): `(TCW * TaskComponent) + ((1 - TCW) * OtherComponents)`
 *   where `OtherComponents` combines active non-task streams (metric, project, engagement) per existing weights,
 *   and `TCW` is excluded when `plannedTasks <= 0` (BR-09 / BR-10).
 * - When `taskWeightPct` is omitted: preserves flat weighted average across active streams.
 */
export function calculateKeyResultScore(
  kr: KeyResultInput,
  options?: { taskWeightPct?: number },
): KeyResultScoreResult {
  const nonTaskBreakdown: ScoreExplainerItem[] = [];
  let taskItem: ScoreExplainerItem | null = null;
  const streams = kr.streams;

  if (streams) {
    if (streams.metric) {
      const s = calculateMetricScore(
        streams.metric.actual,
        streams.metric.target,
        streams.metric.lowerIsBetter ?? kr.lowerIsBetter,
      );
      const w = streams.metric.weight ?? 1;
      nonTaskBreakdown.push({
        label: "Metric",
        sourceType: "metric",
        rawScore: s,
        weight: w,
        weightedContribution: s * w,
        detail: `${streams.metric.actual} / ${streams.metric.target}`,
      });
    }
    if (streams.task) {
      const s = calculateTaskAccrualScore(
        streams.task.completedTasks,
        streams.task.plannedTasks,
      );
      const w = streams.task.weight ?? 1;
      taskItem = {
        label: `Tasks (${streams.task.cadence ?? "weekly"})`,
        sourceType: "task",
        rawScore: s,
        weight: w,
        weightedContribution: s * w,
        detail: `${streams.task.completedTasks} of ${streams.task.plannedTasks} tasks`,
      };
    }
    if (streams.project && streams.project.deliverableScores.length > 0) {
      const avg =
        streams.project.deliverableScores.reduce((a, b) => a + b, 0) /
        streams.project.deliverableScores.length;
      const s = round2(clamp100(avg));
      const w = streams.project.weight ?? 1;
      nonTaskBreakdown.push({
        label: "Project Deliverables",
        sourceType: "project",
        rawScore: s,
        weight: w,
        weightedContribution: s * w,
        detail: `${streams.project.deliverableScores.length} deliverable(s)`,
      });
    }
    if (streams.engagement && streams.engagement.engagementScores.length > 0) {
      const avg =
        streams.engagement.engagementScores.reduce((a, b) => a + b, 0) /
        streams.engagement.engagementScores.length;
      const s = round2(clamp100(avg));
      const w = streams.engagement.weight ?? 1;
      nonTaskBreakdown.push({
        label: "Client Engagements",
        sourceType: "engagement",
        rawScore: s,
        weight: w,
        weightedContribution: s * w,
        detail: `${streams.engagement.engagementScores.length} engagement(s)`,
      });
    }
  }

  // Fallback to direct KR metric if no explicit stream array was provided
  if (nonTaskBreakdown.length === 0 && !taskItem) {
    const s =
      kr.metricType === "binary"
        ? kr.actual >= kr.target && kr.target > 0
          ? 100
          : kr.actual > 0 && kr.target === 0
            ? 100
            : 0
        : calculateMetricScore(kr.actual, kr.target, kr.lowerIsBetter);
    nonTaskBreakdown.push({
      label: kr.metricType === "binary" ? "Binary" : "Metric",
      sourceType: "metric",
      rawScore: s,
      weight: 1,
      weightedContribution: s,
      detail: `${kr.actual} / ${kr.target}`,
    });
  }

  const configuredTcwPct = options?.taskWeightPct ?? kr.taskWeightPct;
  if (configuredTcwPct !== undefined) {
    const otherTotalW = nonTaskBreakdown.reduce((sum, item) => sum + item.weight, 0);
    const otherScore =
      nonTaskBreakdown.length > 0 && otherTotalW > 0
        ? round2(
            nonTaskBreakdown.reduce((sum, item) => sum + item.weightedContribution, 0) /
              otherTotalW,
          )
        : null;

    const hasLinkedTasks = Boolean(streams?.task && streams.task.plannedTasks > 0);
    if (!hasLinkedTasks || !taskItem) {
      // BR-09 / BR-10: no linked tasks (or all cancelled) -> exclude TCW, score on OtherComponents only
      const score = otherScore ?? 0;
      return {
        id: kr.id,
        title: kr.title,
        score,
        weight: kr.weight,
        health: getKrHealth(score),
        breakdown: nonTaskBreakdown.map((b) => ({
          ...b,
          weightedContribution: otherTotalW > 0 ? round2((b.rawScore * b.weight) / otherTotalW) : 0,
        })),
      };
    }

    if (otherScore === null) {
      // Pure task-only KR with no OtherComponents
      return {
        id: kr.id,
        title: kr.title,
        score: taskItem.rawScore,
        weight: kr.weight,
        health: getKrHealth(taskItem.rawScore),
        breakdown: [{ ...taskItem, weight: 1, weightedContribution: taskItem.rawScore }],
      };
    }

    const tcw = clamp100(configuredTcwPct) / 100;
    const otherShare = 1 - tcw;
    const blendedScore = round2(tcw * taskItem.rawScore + otherShare * otherScore);
    const scaledNonTask = nonTaskBreakdown.map((b) => {
      const effectiveW = otherTotalW > 0 ? otherShare * (b.weight / otherTotalW) : 0;
      return {
        ...b,
        weight: round2(effectiveW * 100),
        weightedContribution: round2(b.rawScore * effectiveW),
      };
    });
    const scaledTask: ScoreExplainerItem = {
      ...taskItem,
      weight: round2(tcw * 100),
      weightedContribution: round2(taskItem.rawScore * tcw),
    };

    return {
      id: kr.id,
      title: kr.title,
      score: blendedScore,
      weight: kr.weight,
      health: getKrHealth(blendedScore),
      breakdown: [...scaledNonTask, scaledTask],
    };
  }

  const breakdown = taskItem ? [...nonTaskBreakdown, taskItem] : nonTaskBreakdown;
  const totalW = breakdown.reduce((sum, item) => sum + item.weight, 0);
  const rawScore =
    totalW > 0
      ? round2(
          breakdown.reduce((sum, item) => sum + item.weightedContribution, 0) / totalW,
        )
      : 0;

  return {
    id: kr.id,
    title: kr.title,
    score: rawScore,
    weight: kr.weight,
    health: getKrHealth(rawScore),
    breakdown: breakdown.map((b) => ({
      ...b,
      weightedContribution: totalW > 0 ? round2((b.rawScore * b.weight) / totalW) : 0,
    })),
  };
}

/**
 * §4.2 Objective Score = sum(KR_i * w_i) / sum(w_i)
 */
export function calculateObjectiveScore(obj: ScoredObjectiveInput): ObjectiveScoreResult {
  const krResults = obj.keyResults.map((kr) =>
    calculateKeyResultScore(
      kr,
      obj.taskWeightPct !== undefined ? { taskWeightPct: obj.taskWeightPct } : undefined,
    ),
  );
  const totalW = krResults.reduce((sum, k) => sum + Math.max(0, k.weight), 0);
  const score =
    totalW > 0
      ? round2(
          krResults.reduce((sum, k) => sum + k.score * Math.max(0, k.weight), 0) /
            totalW,
        )
      : 0;

  const breakdown: ScoreExplainerItem[] = krResults.map((k) => ({
    label: k.title,
    sourceType: "kr",
    rawScore: k.score,
    weight: k.weight,
    weightedContribution: totalW > 0 ? round2((k.score * k.weight) / totalW) : 0,
    detail: `Weight ${k.weight}`,
  }));

  return {
    id: obj.id,
    title: obj.title,
    score,
    weight: obj.weight,
    health: getKrHealth(score),
    keyResults: krResults,
    breakdown,
  };
}

/**
 * §4.2 Appraisal Score = sum(Objective_j * W_j) / sum(W_j)
 */
export function calculateAppraisalScore(
  objectives: ScoredObjectiveInput[],
): AppraisalScoreResult {
  const objResults = objectives.map(calculateObjectiveScore);
  const totalW = objResults.reduce((sum, o) => sum + Math.max(0, o.weight), 0);
  const score =
    totalW > 0
      ? round2(
          objResults.reduce((sum, o) => sum + o.score * Math.max(0, o.weight), 0) /
            totalW,
        )
      : 0;

  const breakdown: ScoreExplainerItem[] = objResults.map((o) => ({
    label: o.title,
    sourceType: "objective",
    rawScore: o.score,
    weight: o.weight,
    weightedContribution: totalW > 0 ? round2((o.score * o.weight) / totalW) : 0,
    detail: `${o.weight}% weight`,
  }));

  return {
    score,
    objectives: objResults,
    breakdown,
  };
}
