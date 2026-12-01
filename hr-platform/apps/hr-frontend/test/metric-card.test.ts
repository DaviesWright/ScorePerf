import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const metricCardPath = path.resolve(
  import.meta.dirname,
  "../src/design-system/MetricCard.tsx",
);

test("MetricCard uses flat ledger surfaces without gradients or decorative overload", () => {
  const src = fs.readFileSync(metricCardPath, "utf8");
  assert.ok(!src.includes("linear-gradient"), "MetricCard must not use linear-gradient washes");
  assert.ok(!src.includes("fontWeight: 800"), "MetricCard must not use fontWeight 800");
  assert.ok(!src.includes("translateY"), "MetricCard must not shift position on hover");
  assert.ok(!src.includes("uppercase"), "MetricCard labels must use sentence case");
  assert.ok(src.includes("tabularNums"), "MetricCard must apply tabular numerals to metrics");
  assert.ok(src.includes("focusRing"), "Interactive MetricCard must expose visible keyboard focusRing");
});

test("MetricCard preserves all existing MetricCardVariant members", () => {
  const src = fs.readFileSync(metricCardPath, "utf8");
  for (const v of ["indigo", "emerald", "peach", "blue", "purple", "cyan", "rose", "neutral"]) {
    assert.ok(src.includes(`"${v}"`), `Missing MetricCardVariant member: ${v}`);
  }
});
