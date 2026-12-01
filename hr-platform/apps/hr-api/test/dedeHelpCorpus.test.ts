import { describe, it, expect } from "vitest";
import { normalizeHelpQuery, retrieveDedeHelp } from "@hr-platform/shared";

describe("Dede AI Help Corpus & Retrieval (§4, §6)", () => {
  it("normalizes canonical synonyms like 1:1 and KPI", () => {
    const norm = normalizeHelpQuery("How do I link my 1:1 notes to a KPI?");
    expect(norm).toContain("check-in");
    expect(norm).toContain("key result");
  });

  it("returns high-confidence how-to with citation for check-in to KR", () => {
    const res = retrieveDedeHelp("how do I link a check-in to a KR", "manager");
    expect(res.confidence).toBe("high");
    expect(res.article?.article_id).toBe("HELP-CI-HOW-002");
    expect(res.answer).toContain("HELP-CI-HOW-002");
  });

  it("triggers disambiguation for ambiguous 'score' query", () => {
    const res = retrieveDedeHelp("how is my score calculated", "employee");
    expect(res.confidence).toBe("disambiguate");
    expect(res.answer).toContain("KR score");
    expect(res.answer).toContain("Objective score");
    expect(res.answer).toContain("Appraisal score");
  });

  it("allows manager to retrieve sprint editing guidance", () => {
    const res = retrieveDedeHelp("why can't I edit the sprint", "manager");
    expect(res.confidence).toBe("high");
    expect(res.article?.article_id).toBe("HELP-CE-HOW-004");
  });

  it("returns low-confidence fallback for unsupported invoicing query", () => {
    const res = retrieveDedeHelp("can I export client invoices", "employee");
    expect(res.confidence).toBe("low");
    expect(res.answer).toContain("Contact support");
  });

  it("enforces role filter and refuses HR-admin-only scoring weight config to employees", () => {
    const empRes = retrieveDedeHelp("how do I configure scoring weights", "employee");
    expect(empRes.confidence).toBe("permission_denied");
    expect(empRes.answer).toContain("HR Admins");

    const adminRes = retrieveDedeHelp("how do I configure scoring weights", "hr-admin");
    expect(adminRes.confidence).toBe("high");
    expect(adminRes.article?.article_id).toBe("HELP-SC-HOW-002");
  });
});
