import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dataTablePath = path.resolve(
  import.meta.dirname,
  "../src/design-system/DataTable.tsx",
);

test("DataTable uses sentence-case >=12px headers, tabular numerals, and keyboard focus states", () => {
  const src = fs.readFileSync(dataTablePath, "utf8");
  assert.ok(!src.includes("uppercase"), "DataTable headers must use sentence case");
  assert.ok(!src.includes("0.6875rem"), "DataTable headers must not use 11px text");
  assert.ok(src.includes("tabularNums"), "DataTable cells must apply tabular numerals");
  assert.ok(src.includes("focusRing"), "Interactive DataTable rows must expose keyboard focusRing");
  assert.ok(src.includes('e.key === "Enter"'), "Interactive DataTable rows must support Enter activation");
  assert.ok(src.includes('e.key === " "'), "Interactive DataTable rows must support Space activation");
});

test("DataTable preserves existing props and adds backwards-compatible capabilities", () => {
  const src = fs.readFileSync(dataTablePath, "utf8");
  for (const prop of ["columns", "data", "keyExtractor", "onRowClick", "emptyMessage", "density", "stickyHeader", "selectedKey", "loading", "error", "sortValue"]) {
    assert.ok(src.includes(prop), `Missing DataTable prop/feature: ${prop}`);
  }
});
