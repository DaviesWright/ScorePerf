import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const buttonPath = path.resolve(
  import.meta.dirname,
  "../src/design-system/Button.tsx",
);

test("Button preserves all 5 variants and 3 sizes", () => {
  const src = fs.readFileSync(buttonPath, "utf8");
  for (const v of ["primary", "secondary", "outline", "ghost", "destructive"]) {
    assert.ok(src.includes(`"${v}"`), `Missing ButtonVariant: ${v}`);
  }
  for (const s of ["sm", "md", "lg"]) {
    assert.ok(src.includes(`"${s}"`), `Missing ButtonSize: ${s}`);
  }
});

test("Button implements visible focusRing, 4px grid sizing, and no catch-all transition", () => {
  const src = fs.readFileSync(buttonPath, "utf8");
  assert.ok(src.includes("focusRing"), "Button must render focusRing on keyboard focus");
  assert.ok(src.includes('minHeight: "32px"'), "Button sm must use 32px minHeight");
  assert.ok(src.includes('minHeight: "36px"'), "Button md must use 36px minHeight");
  assert.ok(src.includes('minHeight: "42px"'), "Button lg must use 42px minHeight");
  assert.ok(!src.includes("transition: \"all"), "Button must never use transition: all");
});
