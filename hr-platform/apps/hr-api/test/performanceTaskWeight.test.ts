import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import {
  computeKeyResultBlendedScore,
  createPerformanceCoreRoutes,
  resolveTaskCompletionWeight,
} from "../src/performance-core-routes.ts";

describe("Configurable Task Completion Weight Tests", () => {
  it("resolves objective override > framework default > 30% fallback", () => {
    assert.equal(resolveTaskCompletionWeight({}), 30);
    assert.equal(resolveTaskCompletionWeight({ frameworkDefaultPct: 40 }), 40);
    assert.equal(resolveTaskCompletionWeight({ frameworkDefaultPct: 40, objectiveOverridePct: 20 }), 20);
    assert.equal(resolveTaskCompletionWeight({ frameworkDefaultPct: 40, objectiveOverridePct: 0 }), 0);
  });

  it("computes blended KR score using configured task weight and falls back to 100% metric when no tasks", () => {
    const noTasks = computeKeyResultBlendedScore({
      metricScorePct: 80,
      completedTasks: 0,
      totalTasks: 0,
      taskWeightPct: 30,
    });
    assert.equal(noTasks.blendedScorePct, 80);
    assert.equal(noTasks.appliedTaskWeightPct, 0);

    const with30Pct = computeKeyResultBlendedScore({
      metricScorePct: 80,
      completedTasks: 5,
      totalTasks: 5,
      taskWeightPct: 30,
    });
    // 0.70 * 80 + 0.30 * 100 = 56 + 30 = 86
    assert.equal(with30Pct.blendedScorePct, 86);

    const with50Pct = computeKeyResultBlendedScore({
      metricScorePct: 80,
      completedTasks: 5,
      totalTasks: 5,
      taskWeightPct: 50,
    });
    assert.equal(with50Pct.blendedScorePct, 90);
  });

  it("PATCH /api/v1/performance/settings/task-weight blocks employees with 403 and allows managers/HR", async () => {
    const mockSql = () => Promise.resolve([]);
    const empApp = new Hono<any>();
    empApp.use("*", async (c, next) => {
      c.set("tenant", { companyId: 1, userId: 21, role: "employee" });
      await next();
    });
    empApp.route("/", createPerformanceCoreRoutes(() => mockSql));

    const empRes = await empApp.request("/api/v1/performance/settings/task-weight", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ framework: "OKR", taskWeightPct: 25 }),
    });
    assert.equal(empRes.status, 403);

    const mgrApp = new Hono<any>();
    mgrApp.use("*", async (c, next) => {
      c.set("tenant", { companyId: 1, userId: 10, role: "line_manager" });
      await next();
    });
    mgrApp.route("/", createPerformanceCoreRoutes(() => mockSql));

    const mgrRes = await mgrApp.request("/api/v1/performance/settings/task-weight", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ framework: "OKR", taskWeightPct: 25 }),
    });
    assert.equal(mgrRes.status, 200);
    assert.equal(((await mgrRes.json()) as any).taskWeightPct, 25);
  });
});
