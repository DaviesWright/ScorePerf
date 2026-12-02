import test from "node:test";
import assert from "node:assert/strict";
import {
  computeDeliverableDerivedKrScore,
  computeProjectCompletion,
  isSyncStale,
  mapDeliverableCompletion,
} from "@hr-platform/shared";

test("computeProjectCompletion returns null (Not set) for zero deliverables", () => {
  assert.equal(computeProjectCompletion([]), null);
  assert.equal(
    computeProjectCompletion([{ status: "cancelled", completionPct: 0 }]),
    null,
  );
  assert.equal(
    computeProjectCompletion([{ status: "done", completionPct: 100, isArchived: true }]),
    null,
  );
});

test("computeProjectCompletion divides Done by non-Cancelled active deliverables (AC #2)", () => {
  const pct = computeProjectCompletion([
    { status: "done", completionPct: 100 },
    { status: "done", completionPct: 100 },
    { status: "in_progress", completionPct: 50 },
    { status: "not_started", completionPct: 0 },
    { status: "cancelled", completionPct: 0 },
  ]);
  assert.equal(pct, 50);
});

test("mapDeliverableCompletion maps status defaults and preserves previous pct when blocked (§4)", () => {
  assert.equal(mapDeliverableCompletion("not_started"), 0);
  assert.equal(mapDeliverableCompletion("in_progress"), 50);
  assert.equal(mapDeliverableCompletion("done"), 100);
  assert.equal(mapDeliverableCompletion("blocked", null, 65), 65);
  assert.equal(mapDeliverableCompletion("in_progress", 82.5, 40), 82.5);
});

test("computeDeliverableDerivedKrScore enforces 100% weight sum and computes weighted progress (§5)", () => {
  const completions = new Map<number, number>([
    [1, 100],
    [2, 50],
  ]);
  const valid = computeDeliverableDerivedKrScore(
    [
      { deliverableId: 1, contributionWeight: 60 },
      { deliverableId: 2, contributionWeight: 40 },
    ],
    completions,
  );
  assert.equal(valid.weightsValid, true);
  assert.equal(valid.score, 80);

  const invalid = computeDeliverableDerivedKrScore(
    [
      { deliverableId: 1, contributionWeight: 60 },
      { deliverableId: 2, contributionWeight: 20 },
    ],
    completions,
  );
  assert.equal(invalid.weightsValid, false);
  assert.equal(invalid.score, null);
  assert.equal(invalid.totalWeight, 80);
});

test("isSyncStale detects missing or expired sync timestamps (§8)", () => {
  const now = new Date("2026-12-02T12:00:00Z");
  assert.equal(isSyncStale(null, 6, now), true);
  assert.equal(isSyncStale("2026-12-02T08:00:00Z", 6, now), false);
  assert.equal(isSyncStale("2026-12-02T05:00:00Z", 6, now), true);
});
