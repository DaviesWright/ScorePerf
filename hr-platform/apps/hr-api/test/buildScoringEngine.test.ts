import { describe, it, expect } from "vitest";
import {
  calculateMetricScore,
  calculateTaskAccrualScore,
  calculateKeyResultScore,
  calculateObjectiveScore,
  calculateAppraisalScore,
} from "@hr-platform/shared";

describe("BUILD §4 Scoring Engine", () => {
  it("computes metric and task accrual scores accurately including inverse metrics", () => {
    expect(calculateMetricScore(6, 5, true)).toBe(83.33);
    expect(calculateTaskAccrualScore(7, 10)).toBe(70);
    expect(calculateMetricScore(4.2, 4.5)).toBe(93.33);
    expect(calculateMetricScore(92, 90)).toBe(100);
  });

  it("reproduces the BUILD §4.3 worked appraisal example", () => {
    const o1 = {
      id: "O1",
      title: "Improve customer onboarding",
      weight: 30,
      keyResults: [
        {
          id: "O1-KR1",
          title: "Reduce onboarding to 5 days",
          metricType: "numeric" as const,
          target: 5,
          actual: 6,
          lowerIsBetter: true,
          weight: 2,
        },
        {
          id: "O1-KR2",
          title: "Complete 10 playbooks",
          metricType: "numeric" as const,
          target: 10,
          actual: 7,
          weight: 1,
          streams: { task: { completedTasks: 7, plannedTasks: 10, cadence: "weekly" as const } },
        },
        {
          id: "O1-KR3",
          title: "CSAT >= 4.5",
          metricType: "numeric" as const,
          target: 4.5,
          actual: 4.2,
          weight: 1,
        },
      ],
    };

    const o3 = {
      id: "O3",
      title: "Launch v2 platform",
      weight: 30,
      keyResults: [
        {
          id: "O3-KR1",
          title: "Platform deliverables",
          metricType: "percentage" as const,
          target: 100,
          actual: 80,
          weight: 2,
          streams: { project: { deliverableScores: [90, 70] } },
        },
        {
          id: "O3-KR2",
          title: "Uptime SLA",
          metricType: "percentage" as const,
          target: 99.9,
          actual: 99.9,
          weight: 1,
        },
        {
          id: "O3-KR3",
          title: "Launch tasks",
          metricType: "numeric" as const,
          target: 5,
          actual: 4,
          weight: 1,
          streams: { task: { completedTasks: 4, plannedTasks: 5 } },
        },
      ],
    };

    const o4 = {
      id: "O4",
      title: "Expand enterprise clients",
      weight: 40,
      keyResults: [
        {
          id: "O4-KR1",
          title: "Enterprise engagements",
          metricType: "percentage" as const,
          target: 100,
          actual: 80,
          weight: 2,
          streams: { engagement: { engagementScores: [85, 75] } },
        },
        {
          id: "O4-KR2",
          title: "Client CSAT",
          metricType: "numeric" as const,
          target: 90,
          actual: 92,
          weight: 1,
        },
        {
          id: "O4-KR3",
          title: "Account tasks",
          metricType: "numeric" as const,
          target: 20,
          actual: 16,
          weight: 1,
          streams: { task: { completedTasks: 16, plannedTasks: 20 } },
        },
      ],
    };

    const r1 = calculateObjectiveScore(o1);
    const r3 = calculateObjectiveScore(o3);
    const r4 = calculateObjectiveScore(o4);
    expect(r1.score).toBe(82.5);
    expect(r3.score).toBe(85);
    expect(r4.score).toBe(85);

    const appraisal = calculateAppraisalScore([o1, o3, o4]);
    expect(appraisal.score).toBe(84.25);
    expect(appraisal.breakdown).toHaveLength(3);
  });

  it("combines multiple active streams in a single KR", () => {
    const kr = calculateKeyResultScore({
      id: "KR-MULTI",
      title: "Delivery + Tasks",
      metricType: "percentage",
      target: 100,
      actual: 80,
      weight: 1,
      streams: {
        metric: { actual: 80, target: 100, weight: 1 },
        task: { completedTasks: 6, plannedTasks: 10, weight: 1 },
      },
    });
    expect(kr.score).toBe(70);
    expect(kr.health).toBe("at-risk");
    expect(kr.breakdown).toHaveLength(2);
  });
});
