import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const badgePath = path.resolve(
  import.meta.dirname,
  "../src/design-system/Badge.tsx",
);

test("Badge preserves all 8 variants and frameworkVariant helper", () => {
  const src = fs.readFileSync(badgePath, "utf8");
  for (const v of ["neutral", "success", "warning", "error", "info", "okr", "mbo", "bsc"]) {
    assert.ok(src.includes(`"${v}"`), `Missing BadgeVariant: ${v}`);
  }
  assert.ok(src.includes("export const frameworkVariant"), "Missing frameworkVariant export");
});

test("Badge enforces >=12px floor, WCAG warning contrast, tabularNums, and aria-hidden dot", () => {
  const src = fs.readFileSync(badgePath, "utf8");
  assert.ok(!src.includes('"11px"'), "Badge must not use 11px text");
  assert.ok(src.includes("colors.peachDark"), "Warning badge must use peachDark for >=4.5:1 contrast");
  assert.ok(src.includes("tabularNums"), "Badge must apply tabularNums");
  assert.ok(src.includes('aria-hidden="true"'), "Decorative status dot must be aria-hidden");
});
