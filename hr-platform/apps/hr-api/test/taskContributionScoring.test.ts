import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateAppraisalScore,
  calculateKeyResultScore,
  calculateObjectiveScore,
  resolveEffectiveTaskWeight,
} from "@hr-platform/shared";

describe("Q1/Q2 Task Contribution Weight (TCW) Scoring Engine", () => {
  it("resolves Objective override > period default > 30% fallback with 0..100 clamping", () => {
    assert.equal(resolveEffectiveTaskWeight({}), 30);
    assert.equal(resolveEffectiveTaskWeight({ periodDefaultPct: 25 }), 25);
    assert.equal(resolveEffectiveTaskWeight({ periodDefaultPct: 25, objectiveOverridePct: 40 }), 40);
    assert.equal(resolveEffectiveTaskWeight({ periodDefaultPct: 25, objectiveOverridePct: 0 }), 0);
    assert.equal(resolveEffectiveTaskWeight({ objectiveOverridePct: 120 }), 100);
    assert.equal(resolveEffectiveTaskWeight({ objectiveOverridePct: -10 }), 0);
  });

  it("reproduces spec §3.4 worked example (4/5 actions + 70 metric at 30% TCW = 73, O1 = 78.67, Appraisal = 81.2)", () => {
    const o1 = calculateObjectiveScore({
      id: "O1",
      title: "Improve client onboarding",
      weight: 60,
      taskWeightPct: resolveEffectiveTaskWeight({ periodDefaultPct: 30 }),
      keyResults: [
        {
          id: "KR1",
          title: "Improve client onboarding",
          metricType: "numeric",
          target: 100,
          actual: 70,
          weight: 2,
          streams: {
            metric: { actual: 70, target: 100 },
            task: { completedTasks: 4, plannedTasks: 5 },
          },
        },
        {
          id: "KR2",
          title: "Onboarding NPS",
          metricType: "numeric",
          target: 100,
          actual: 90,
          weight: 1,
        },
      ],
    });

    assert.equal(o1.keyResults[0].score, 73);
    assert.equal(o1.score, 78.67);

    const appraisal = calculateAppraisalScore([
      {
        id: "O1",
        title: "Improve client onboarding",
        weight: 60,
        taskWeightPct: 30,
        keyResults: [
          {
            id: "KR1",
            title: "Improve client onboarding",
            metricType: "numeric",
            target: 100,
            actual: 70,
            weight: 2,
            streams: {
              metric: { actual: 70, target: 100 },
              task: { completedTasks: 4, plannedTasks: 5 },
            },
          },
          {
            id: "KR2",
            title: "Onboarding NPS",
            metricType: "numeric",
            target: 100,
            actual: 90,
            weight: 1,
          },
        ],
      },
      {
        id: "O2",
        title: "Operational excellence",
        weight: 40,
        keyResults: [
          { id: "KR3", title: "SLA", metricType: "percentage", target: 100, actual: 85, weight: 1 },
        ],
      },
    ]);

    assert.equal(appraisal.score, 81.2);
  });

  it("combines multiple non-task inputs into OtherComponents before weighting against TCW (Q2)", () => {
    const kr = calculateKeyResultScore(
      {
        id: "KR-Q2",
        title: "Multi-stream KR",
        metricType: "percentage",
        target: 100,
        actual: 80,
        weight: 1,
        streams: {
          metric: { actual: 80, target: 100, weight: 1 },
          project: { deliverableScores: [60], weight: 1 },
          task: { completedTasks: 4, plannedTasks: 5 },
        },
      },
      { taskWeightPct: 30 },
    );
    // OtherComponents = (80 + 60) / 2 = 70; TaskComponent = 80; KR = 0.30*80 + 0.70*70 = 73
    assert.equal(kr.score, 73);
  });

  it("excludes TCW when plannedTasks is 0 or no task stream exists (BR-09 / BR-10)", () => {
    const kr = calculateKeyResultScore(
      {
        id: "KR-ZERO",
        title: "No linked actions",
        metricType: "percentage",
        target: 100,
        actual: 70,
        weight: 1,
        streams: {
          metric: { actual: 70, target: 100 },
          task: { completedTasks: 0, plannedTasks: 0 },
        },
      },
      { taskWeightPct: 30 },
    );
    assert.equal(kr.score, 70);
    assert.equal(kr.breakdown.length, 1);
  });

  it("supports 0% and 100% TCW extremes (BR-15) and preserves legacy flat mode when taskWeightPct is omitted", () => {
    const baseKr = {
      id: "KR-EXT",
      title: "Extreme TCW",
      metricType: "percentage" as const,
      target: 100,
      actual: 70,
      weight: 1,
      streams: {
        metric: { actual: 70, target: 100, weight: 1 },
        task: { completedTasks: 4, plannedTasks: 5, weight: 1 },
      },
    };
    assert.equal(calculateKeyResultScore(baseKr, { taskWeightPct: 0 }).score, 70);
    assert.equal(calculateKeyResultScore(baseKr, { taskWeightPct: 100 }).score, 80);
    // Legacy flat mode: (70 + 80) / 2 = 75
    assert.equal(calculateKeyResultScore(baseKr).score, 75);
  });
});
