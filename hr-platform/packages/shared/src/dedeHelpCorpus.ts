// ============================================================================
// ScoReviwHR — Help Documentation & Dede AI Retrieval Engine
// Implements Help Corpus & Retrieval Specification (§2, §3, §4, §5, §6):
//   - Canonical glossary & synonym normalization
//   - Role-scoped article catalog (ACCOUNT, CI, OKR, SC, PM, PPL, CE, LMS, APR, EX, GOV, SUP)
//   - Hybrid phrase + keyword scoring, disambiguation, permission refusal, fallback
// ============================================================================

export type HelpAudience = "all" | "employee" | "manager" | "hr-admin" | "executive";
export type HelpArticleType =
  | "how-to"
  | "concept"
  | "reference"
  | "troubleshooting"
  | "faq"
  | "release-note";

export interface HelpArticle {
  article_id: string;
  title: string;
  type: HelpArticleType;
  audience: HelpAudience[];
  module: string;
  summary: string;
  steps?: string[];
  body?: string;
  keywords: string[];
  phrases: string[];
  permissions_note?: string;
  related_articles?: string[];
}

export interface DedeRetrievalResult {
  confidence: "high" | "medium" | "low" | "disambiguate" | "permission_denied";
  answer: string;
  article?: HelpArticle;
  alternatives?: HelpArticle[];
}

export const CANONICAL_SYNONYMS: Array<[RegExp, string]> = [
  [/\b(1:1|one-on-one|one on one|catch-up|catch up|sync|meeting notes)\b/g, "check-in"],
  [/\b(kpis?|measures?|key results?|krs?)\b/g, "key result"],
  [/\b(utilisation|utilization|capacity|bandwidth|fte)\b/g, "staff allocation"],
  [/\b(overbooked|over capacity|double-booked|overallocated)\b/g, "over-allocation"],
  [/\b(audit trail|proof|work history)\b/g, "evidence trail"],
  [/\b(client project|account work)\b/g, "client engagement"],
  [/\b(learning platform|course system|coursera)\b/g, "lms"],
  [/\b(unlinked item|unmapped deliverable)\b/g, "orphan deliverable"],
  [/\b(empty kr|unlinked kr)\b/g, "starved kr"],
  [/\b(moderation|normalization)\b/g, "calibration"],
  [/\b(shared with client|external)\b/g, "client-visible"],
  [/\b(rollover)\b/g, "carry over"],
];

export const HELP_ARTICLES: HelpArticle[] = [
  {
    article_id: "HELP-CI-HOW-002",
    title: "How to link a check-in to a Key Result",
    type: "how-to",
    audience: ["manager", "employee"],
    module: "CI",
    summary: "Attach one-on-one check-in notes and metric updates directly to a Key Result so they count toward its score.",
    steps: [
      "Open the **Check-ins** tab and select the check-in.",
      "Select **Link to KR**.",
      "Choose one or more target Key Results.",
      "Add progress or metric notes if needed and toggle **Include in Appraisal**.",
      "Click **Save**.",
    ],
    keywords: ["check-in", "key result", "link", "attach", "map", "notes"],
    phrases: ["link a check-in", "link check-in to kr", "check-in to key result"],
    permissions_note: "Managers and employees can link check-ins they participate in.",
  },
  {
    article_id: "HELP-CI-HOW-003",
    title: "How to include a check-in in an appraisal",
    type: "how-to",
    audience: ["manager"],
    module: "CI",
    summary: "Mark check-in records so they appear read-only as evidence in the formal appraisal workspace.",
    steps: [
      "Open **Performance Management → Check-ins**.",
      "Locate the employee's check-in row.",
      "Toggle **Include in Appraisal** (or click **Include All in Appraisal** for bulk selection).",
    ],
    keywords: ["check-in", "appraisal", "include", "evidence", "bulk"],
    phrases: ["include a check-in in an appraisal", "include in appraisal", "check-in appraisal"],
    permissions_note: "Only Managers and HR Admins can toggle appraisal inclusion.",
  },
  {
    article_id: "HELP-OKR-HOW-002",
    title: "How to add Key Results to an objective",
    type: "how-to",
    audience: ["employee", "manager"],
    module: "OKR",
    summary: "Add multiple measurable Key Results under a single Objective and track their rolled-up score.",
    steps: [
      "Open **My Performance → Objectives**.",
      "Click **Manage KRs** on the Objective row to open the Key Results drawer.",
      "Click **+ Add Key Result**, pick a metric type (`numeric`, `percentage`, `milestone`, `binary`), set Target and Weight, and click **Add Key Result**.",
      "Click **Save Key Results** to roll up the new score.",
    ],
    keywords: ["objective", "key result", "add", "multiple", "drawer", "okr"],
    phrases: ["add key results", "add kr to objective", "multiple key results", "manage krs"],
  },
  {
    article_id: "HELP-SC-HOW-001",
    title: "How to understand your appraisal score",
    type: "how-to",
    audience: ["all"],
    module: "SC",
    summary: "Inspect the exact inputs, weights, and formulas behind any Key Result, Objective, or Appraisal score.",
    steps: [
      "Locate any score pill (for example, `82.5%`) next to an Objective or Appraisal.",
      "Click the score pill to open the **Why this score?** breakdown popover.",
      "Review each contributing input (metrics, tasks, deliverables, engagements) and its weight.",
    ],
    keywords: ["score", "appraisal", "breakdown", "explainer", "why", "rating"],
    phrases: ["understand your appraisal score", "why is my score", "score explainer", "score breakdown"],
  },
  {
    article_id: "HELP-SC-HOW-002",
    title: "How to configure scoring weights",
    type: "how-to",
    audience: ["hr-admin"],
    module: "SC",
    summary: "HR Admins configure cycle-wide framework weights, task completion weights, and calibration policies.",
    steps: [
      "Open **Performance Management → Settings → Framework & Weights**.",
      "Adjust perspective, Key Result, or task completion weights.",
      "Click **Save Framework Settings**.",
    ],
    keywords: ["configure", "weights", "scoring", "settings", "cycle", "admin"],
    phrases: ["configure scoring weights", "change scoring weights", "task completion weight"],
    permissions_note: "Scoring weights are configured by HR Admins in Cycles & Scoring / Settings.",
  },
  {
    article_id: "HELP-CE-HOW-003",
    title: "How to create a sprint",
    type: "how-to",
    audience: ["manager", "hr-admin"],
    module: "CE",
    summary: "Create a time-boxed sprint inside a Client Engagement or Project with owner, dates, and goal.",
    steps: [
      "Open **Client Engagements** and click **View Sprints** on the project card.",
      "Click **New Sprint**.",
      "Enter Sprint Name, Status, Goal, Owner, Start/End dates, and Progress.",
      "Click **Create Sprint**.",
    ],
    keywords: ["sprint", "create", "project", "client engagement", "dates", "goal"],
    phrases: ["create a sprint", "create sprint", "new sprint", "add sprint"],
  },
  {
    article_id: "HELP-CE-HOW-004",
    title: "How to edit a sprint",
    type: "how-to",
    audience: ["manager", "hr-admin"],
    module: "CE",
    summary: "Update sprint status, dates, owner, or completion percentage before the sprint is closed.",
    steps: [
      "Open **Client Engagements** and click **View Sprints** on the project card.",
      "Click **Edit Sprint** on the sprint you want to update.",
      "Update the fields (post-start date changes may require a reason note) and click **Save Sprint**.",
    ],
    keywords: ["sprint", "edit", "update", "dates", "closed", "progress"],
    phrases: ["edit a sprint", "edit the sprint", "edit sprint", "update sprint"],
    permissions_note: "Engagement owners, delivery leads, and HR Admins can edit sprints until closed.",
  },
  {
    article_id: "HELP-CE-TRB-001",
    title: "Why am I over 100% allocated?",
    type: "troubleshooting",
    audience: ["all"],
    module: "CE",
    summary: "Over-allocation triggers when your combined project and client engagement assignments exceed 100% in overlapping dates.",
    steps: [
      "Open **My Engagements** or **Resource Heatmap** to view overlapping assignments.",
      "Check allocation percentages across active projects and client engagements.",
      "Ask your manager or delivery lead to adjust sprint allocation or replace staff.",
    ],
    keywords: ["over-allocation", "100%", "staff allocation", "warning", "overbooked"],
    phrases: ["over 100% allocated", "allocation exceeds 100%", "why am i over allocated"],
  },
  {
    article_id: "HELP-PPL-HOW-001",
    title: "How to link a deliverable to a Key Result",
    type: "how-to",
    audience: ["employee", "manager"],
    module: "PPL",
    summary: "Connect project or engagement deliverables to individual or organizational Key Results with a contribution weight.",
    steps: [
      "Open the project or engagement deliverable card.",
      "Select **Link to KR** to open the linkage drawer.",
      "Choose the target Key Result and set the contribution weight (capped at 100% per KR).",
      "Submit for manager approval if employee-proposed.",
    ],
    keywords: ["link", "deliverable", "key result", "weight", "linkage", "evidence"],
    phrases: ["link a deliverable", "link deliverable to kr", "deliverable to key result"],
  },
  {
    article_id: "HELP-LMS-HOW-001",
    title: "How to assign and monitor LMS courses",
    type: "how-to",
    audience: ["manager", "hr-admin"],
    module: "LMS",
    summary: "Assign Coursera or integrated LMS courses to staff and monitor completion from ScoReviwHR.",
    steps: [
      "Verify the Coursera Enterprise LMS connection in **Company Setup → System Integrations**.",
      "Open **Learning** and select **Assign Course**.",
      "Pick the course, assignees, and due date; optionally link it to a development KR.",
    ],
    keywords: ["lms", "coursera", "course", "assign", "learning", "integration"],
    phrases: ["assign a course", "lms integration", "coursera integration", "monitor learning"],
  },
  {
    article_id: "HELP-LEAVE-HOW-001",
    title: "How to apply for leave",
    type: "how-to",
    audience: ["all"],
    module: "LEAVE",
    summary: "Submit annual, sick, study, or compassionate leave with automatic squad coverage evaluation.",
    steps: [
      "Open **Leave & Roster** in the navigation bar.",
      "Click **Apply for Leave** and choose the leave type and dates.",
      "Review squad coverage / clash risk and submit for Line Manager & HR endorsement.",
    ],
    keywords: ["leave", "holiday", "vacation", "time off", "roster", "apply"],
    phrases: ["apply for leave", "leave balances", "request leave"],
  },
  {
    article_id: "HELP-ORG-CON-001",
    title: "How to read the company organogram",
    type: "concept",
    audience: ["all"],
    module: "ORG",
    summary: "Understand solid-line administrative reporting and dotted-line functional alignment in the Organogram.",
    steps: [
      "Open **Organogram** from the navigation bar.",
      "Use the top toggles to filter **Solid Lines** (line managers) and **Dotted Lines** (squad/practice leads).",
    ],
    keywords: ["organogram", "hierarchy", "reporting", "solid", "dotted", "manager"],
    phrases: ["company organogram", "reporting structure", "solid and dotted"],
  },
];

const DISAMBIGUATION_MAP: Array<{
  term: string;
  moduleHints: string[];
  prompt: string;
}> = [
  {
    term: "score",
    moduleHints: ["kr", "key result", "objective", "appraisal", "why", "explain", "weight", "configure"],
    prompt:
      '"Score" can mean three things here. Which do you mean?\n• **KR score** — how a single Key Result is scored\n• **Objective score** — how Key Results roll up\n• **Appraisal score** — how objectives combine for your review',
  },
  {
    term: "link",
    moduleHints: ["check-in", "checkin", "deliverable", "engagement", "objective", "kr", "key result"],
    prompt:
      '"Link" can apply to multiple items. Which do you want to link?\n• **Link check-in to KR**\n• **Link deliverable to KR**\n• **Link engagement to objective**',
  },
  {
    term: "sprint",
    moduleHints: ["create", "new", "edit", "change", "carry", "rollover", "delete"],
    prompt:
      'What would you like to do with a **sprint**?\n• **Create a sprint**\n• **Edit a sprint**\n• **Carry over sprint items**',
  },
];

export function normalizeHelpQuery(raw: string): string {
  let q = raw.toLowerCase().replace(/[?!.,'"]/g, " ").replace(/\s+/g, " ").trim();
  for (const [pattern, replacement] of CANONICAL_SYNONYMS) {
    q = q.replace(pattern, replacement);
  }
  return q.replace(/\s+/g, " ").trim();
}

function audienceAllows(article: HelpArticle, role: HelpAudience): boolean {
  if (role === "hr-admin") return true;
  if (article.audience.includes("all")) return true;
  if (article.audience.includes(role)) return true;
  return false;
}

function formatArticleAnswer(article: HelpArticle): string {
  const parts: string[] = [article.summary];
  if (article.steps && article.steps.length > 0) {
    const visible = article.steps.slice(0, 5);
    parts.push(visible.map((s, i) => `${i + 1}. ${s}`).join("\n"));
  }
  if (article.permissions_note) {
    parts.push(`*Permissions:* ${article.permissions_note}`);
  }
  parts.push(`Read more: **${article.title}** (${article.article_id}).`);
  return parts.join("\n\n");
}

export function retrieveDedeHelp(
  rawQuery: string,
  userRole: HelpAudience = "employee",
): DedeRetrievalResult {
  const normalized = normalizeHelpQuery(rawQuery);
  const tokens = normalized.split(" ").filter((t) => t.length > 1);

  // Check disambiguation first when query is short/ambiguous without module context
  for (const rule of DISAMBIGUATION_MAP) {
    if (
      tokens.includes(rule.term) &&
      !rule.moduleHints.some((h) => normalized.includes(h))
    ) {
      return { confidence: "disambiguate", answer: rule.prompt };
    }
  }

  // Score all articles (both permitted and restricted) to detect permission refusals
  const scored = HELP_ARTICLES.map((article) => {
    let score = 0;
    for (const phrase of article.phrases) {
      if (normalized.includes(phrase)) score += 4;
    }
    for (const kw of article.keywords) {
      if (normalized.includes(kw)) score += 1.5;
    }
    const titleNorm = normalizeHelpQuery(article.title);
    for (const t of tokens) {
      if (titleNorm.includes(t)) score += 0.8;
    }
    return { article, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const permitted = scored.filter((s) => audienceAllows(s.article, userRole));

  // If top overall match is restricted for this role, return explicit permission refusal (§6 Ex 5)
  if (scored.length > 0 && scored[0].score >= 3 && !audienceAllows(scored[0].article, userRole)) {
    const topRestricted = scored[0].article;
    const alt = permitted[0]?.article;
    const altHint = alt ? `\n\nRead more: **${alt.title}** (${alt.article_id}).` : "";
    return {
      confidence: "permission_denied",
      article: topRestricted,
      answer: `${topRestricted.permissions_note ?? "This action requires higher permissions."} You don't have access to perform this action.${altHint}`,
    };
  }

  if (permitted.length === 0 || permitted[0].score < 2) {
    const related = HELP_ARTICLES.filter((a) => audienceAllows(a, userRole))
      .slice(0, 3)
      .map((a) => a.title)
      .join(", ");
    return {
      confidence: "low",
      alternatives: HELP_ARTICLES.filter((a) => audienceAllows(a, userRole)).slice(0, 3),
      answer: `I couldn't find that in ScoReviwHR help. Related topics: ${related}. Need more help? Contact support.`,
    };
  }

  const top = permitted[0];
  if (top.score >= 3.5) {
    return {
      confidence: "high",
      article: top.article,
      answer: formatArticleAnswer(top.article),
    };
  }

  return {
    confidence: "medium",
    article: top.article,
    alternatives: permitted.slice(1, 3).map((p) => p.article),
    answer: `${formatArticleAnswer(top.article)}\n\nDid you mean: ${permitted
      .slice(1, 3)
      .map((p) => p.article.title)
      .join(" or ")}?`,
  };
}
