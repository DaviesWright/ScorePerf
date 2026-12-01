import { test } from "node:test";
import assert from "node:assert/strict";
import {
  colors,
  typography,
  text,
  radii,
  space,
  motion,
  transitions,
} from "../src/design-system/tokens";

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fg: string, bg: string): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

test("text roles meet WCAG 2.1 AA (>= 4.5:1) on ledger surfaces", () => {
  const surfaces = [colors.surface, colors.bgApp, colors.surfaceSubtle];
  const roles = [colors.textPrimary, colors.textSecondary, colors.textMuted];
  for (const bg of surfaces) {
    for (const fg of roles) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(ratio >= 4.5, `Expected ${fg} on ${bg} >= 4.5:1, got ${ratio.toFixed(2)}:1`);
    }
  }
});

test("framework badges preserve meaningful colors and meet 4.5:1 contrast", () => {
  assert.ok(contrastRatio(colors.frameworkBsc, colors.frameworkBscBg) >= 4.5);
  assert.ok(contrastRatio(colors.frameworkOkr, colors.frameworkOkrBg) >= 4.5);
  assert.ok(contrastRatio(colors.frameworkMbo, colors.frameworkMboBg) >= 4.5);
});

test("radius tokens strictly increase across sm, md, lg, xl", () => {
  const px = (v: string) => parseInt(v, 10);
  assert.ok(px(radii.sm) < px(radii.md));
  assert.ok(px(radii.md) < px(radii.lg));
  assert.ok(px(radii.lg) < px(radii.xl));
});

test("typography scale enforces >=12px floor and preserves weight 700", () => {
  const px = (v: string) => parseInt(v, 10);
  assert.ok(px(text.micro.fontSize) >= 12);
  assert.ok(px(text.body.fontSize) >= 15);
  assert.equal(typography.weights.bold, 700);
});

test("spacing grid uses 4px multiples and transitions never use 'all'", () => {
  for (const val of Object.values(space)) {
    assert.equal(parseInt(val, 10) % 4, 0);
  }
  assert.ok(!transitions.default.includes(" all "));
  assert.ok(motion.fast.includes("cubic-bezier(0.22, 1, 0.36, 1)"));
});
