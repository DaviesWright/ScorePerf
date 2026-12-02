import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sidebarPath = path.resolve(
  import.meta.dirname,
  "../src/components/shell/AppSidebar.tsx",
);

test("AppSidebar uses isEffectiveCollapsed consistently for labels and badges", () => {
  const src = fs.readFileSync(sidebarPath, "utf8");
  assert.ok(src.includes("!isEffectiveCollapsed && <span>Ask Dede AI</span>"));
  assert.ok(src.includes("!isEffectiveCollapsed && <span>{item.label}</span>"));
  assert.ok(src.includes("!isEffectiveCollapsed && item.badge"));
  assert.ok(!src.includes("!collapsed && <span>Ask Dede AI</span>"));
  assert.ok(!src.includes("!collapsed && <span>{item.label}</span>"));
  assert.ok(!src.includes("!collapsed && item.badge"));
});

test("AppSidebar provides aria-current, aria-label, title, and visible focus rings", () => {
  const src = fs.readFileSync(sidebarPath, "utf8");
  assert.ok(src.includes('aria-current={isActive ? "page" : undefined}'));
  assert.ok(src.includes("aria-label={accessibleName}"));
  assert.ok(src.includes("title={isEffectiveCollapsed ?"));
  assert.ok(src.includes(".sc-sidebar button:focus-visible"));
});

test("AppSidebar removes decorative text badges and linear-gradient while retaining numeric counts", () => {
  const src = fs.readFileSync(sidebarPath, "utf8");
  for (const decorative of [
    '"ESS"',
    '"Balances & Plan"',
    '"Milestones"',
    '"Goals & Review"',
    '"20 Skills"',
    '"Payslips & Docs"',
    '"Subtree"',
    '"Live Intel"',
    '"60 Reports"',
    '"Strategy"',
    '"Cycles & Scales"',
    '"AI"',
    '"Approvals"',
    '"Config"',
    '"Maker-Checker"',
    '"Hierarchy"',
  ]) {
    assert.ok(!src.includes(`badge: ${decorative}`), `Decorative badge should be removed: ${decorative}`);
  }
  assert.ok(!src.includes("linear-gradient"), "Dede trigger should not use linear-gradient");
  assert.ok(src.includes("counts.leaves > 0"), "Must retain numeric pending leaves count");
  assert.ok(src.includes("counts.tickets > 0"), "Must retain numeric open tickets count");
  for (const total of ["counts.employees", "counts.projects", "counts.cycles", "counts.assets"]) {
    assert.ok(!src.includes(total), `Informational total badge should be removed: ${total}`);
  }
});

test("AppSidebar renders discoverable Expand sidebar button when pinned and collapsed", () => {
  const src = fs.readFileSync(sidebarPath, "utf8");
  assert.ok(src.includes("!isMobileViewport && isPinned && collapsed"));
  assert.ok(src.includes('aria-label="Expand sidebar"'));
  assert.ok(src.includes("onClick={() => setCollapsed(false)}"));
});
