import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const headerPath = path.resolve(
  import.meta.dirname,
  "../src/components/shell/AppHeader.tsx",
);

test("AppHeader uses a semantic button for search with flexible responsive sizing", () => {
  const src = fs.readFileSync(headerPath, "utf8");
  assert.ok(!src.includes('width: "360px"'), "Search trigger must not use fixed 360px width");
  assert.ok(src.includes('flex: "1 1 140px"'), "Search trigger must use flexible width");
  assert.ok(src.includes("onClick={onOpenCommandPalette}"), "Search trigger must invoke onOpenCommandPalette");
  assert.ok(src.includes('aria-label={`${searchPlaceholder} (⌘K)`}'), "Search trigger must have accessible name");
});

test("AppHeader gates EN/FR and Sandbox interactive buttons on wired handlers", () => {
  const src = fs.readFileSync(headerPath, "utf8");
  assert.ok(src.includes("{onToggleLocale && ("), "EN/FR button must only render when onToggleLocale is wired");
  assert.ok(src.includes("{onToggleSandbox ? ("), "Live/Sandbox toggle must only be interactive when onToggleSandbox is wired");
  assert.ok(!src.includes("internalLocale"), "Must not fake local locale state");
  assert.ok(!src.includes("internalSandbox"), "Must not fake local sandbox state");
});

test("AppHeader provides focus-visible styles and accessible Create/Jump menu", () => {
  const src = fs.readFileSync(headerPath, "utf8");
  assert.ok(src.includes(".sc-header button:focus-visible"));
  assert.ok(src.includes('aria-haspopup="menu"'));
  assert.ok(src.includes("aria-expanded={showQuickMenu}"));
  assert.ok(src.includes('role="menu"'));
  assert.ok(src.includes('role="menuitem"'));
  assert.ok(src.includes('e.key === "Escape"'));
});
