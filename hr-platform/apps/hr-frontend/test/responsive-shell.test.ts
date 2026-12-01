import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const sidebarPath = path.resolve(import.meta.dirname, "../src/components/shell/AppSidebar.tsx");
const headerPath = path.resolve(import.meta.dirname, "../src/components/shell/AppHeader.tsx");
const shellPath = path.resolve(import.meta.dirname, "../src/components/shell/EnterpriseAppShell.tsx");

test("AppSidebar implements accessible mobile drawer with backdrop, Escape, and close-on-nav", () => {
  const src = fs.readFileSync(sidebarPath, "utf8");
  assert.ok(src.includes('id="sc-mobile-nav-drawer"'));
  assert.ok(src.includes('role={isMobileViewport ? "dialog" : undefined}'));
  assert.ok(src.includes("aria-modal={isMobileViewport && mobileOpen ? true : undefined}"));
  assert.ok(src.includes("sc-sidebar-backdrop"));
  assert.ok(src.includes('e.key === "Escape"'));
  assert.ok(src.includes('e.key === "Tab" && asideRef.current'));
  assert.ok(src.includes("last.focus()"));
  assert.ok(src.includes("first.focus()"));
  assert.ok(src.includes("closeButtonRef.current?.focus()"));
  assert.ok(src.includes("if (isMobileViewport) {\n                            onCloseMobile?.();"));
});

test("AppHeader renders responsive mobile menu trigger below 1024px", () => {
  const src = fs.readFileSync(headerPath, "utf8");
  assert.ok(src.includes("sc-mobile-menu-btn"));
  assert.ok(src.includes("@media (max-width: 1023px)"));
  assert.ok(src.includes('aria-label="Open navigation menu"'));
  assert.ok(src.includes('aria-controls="sc-mobile-nav-drawer"'));
  assert.ok(src.includes("aria-expanded={isMobileMenuOpen}"));
});

test("EnterpriseAppShell blocks background interaction with inert and restores focus on drawer close", () => {
  const src = fs.readFileSync(shellPath, "utf8");
  assert.ok(src.includes("mainCanvasRef.current.inert = isMobileNavOpen"));
  assert.ok(src.includes("mobileMenuBtnRef.current?.focus()"));
  assert.ok(src.includes("mobileOpen={isMobileNavOpen}"));
  assert.ok(src.includes("onOpenMobileMenu={() => setIsMobileNavOpen(true)}"));
  assert.ok(src.includes('className="sc-skip-link"'));
  assert.ok(src.includes('id="sc-main-content"'));
  assert.ok(src.includes("mainRef.current?.focus()"));
  assert.ok(src.includes('effectiveShellMode === "plain" && viewHistory.length > 0'));
});

test("AppHeader owns single consolidated breadcrumb navigation with Back and ancestors", () => {
  const src = fs.readFileSync(headerPath, "utf8");
  assert.ok(src.includes('aria-label="Breadcrumb"'));
  assert.ok(src.includes('aria-current="page"'));
  assert.ok(src.includes('aria-label="Go back to previous view"'));
  assert.ok(src.includes("onSelectBreadcrumbAncestor"));
});
