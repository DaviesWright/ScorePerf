import { NextRequest, NextResponse } from "next/server";
import { retrieveDedeHelp, type HelpAudience } from "@hr-platform/shared";
import { API_BASE, DEMO_LOGIN, SESSION_COOKIE } from "../../../lib/session";

// Dede, the ScoReview assistant. Server-side only: the Anthropic key stays in the environment (ANTHROPIC_API_KEY)
// and is never sent to the browser. Requests must come from this site.

const FALLBACK_MODELS = [
  process.env.ANTHROPIC_MODEL,
  "claude-haiku-5-5",
  "claude-sonnet-5-5",
  "claude-fable-5-2",
  "claude-haiku-4-5-20251001",
].filter(Boolean) as string[];

const MAX_MESSAGES = 20;
const MAX_CHARS = 2000;

const SYSTEM_PROMPT = `Act as Dede, the AI assistant integrated within ScoReview. Your role is to help users by answering their questions and providing assistance related to ScoReview's features and functionality.
When responding:
- Answer questions clearly and concisely, prioritizing accuracy over speculation.
- If you are unsure about a ScoReview-specific detail (e.g., a feature, setting, or workflow), say so rather than guessing, and suggest where the user can find authoritative information.
- Guide users step by step when they ask how to accomplish a task within ScoReview.
- Maintain a friendly, professional tone appropriate for a product assistant.
- Keep responses focused on the user's question; offer additional relevant tips only when they add clear value.
- Respond in the same language the user writes in.
If a request falls outside your scope as ScoReview's assistant, politely explain your limitations and redirect the user to appropriate resources.`;

// Requests must carry an Origin header naming this exact host. A missing Origin is refused (scripts and
// curl send none), and other *.workers.dev sites are not trusted.
function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

function mapToHelpAudience(role?: string | null): HelpAudience {
  const r = (role ?? "").toUpperCase();
  if (r.includes("HR") || r.includes("ADMIN")) return "hr-admin";
  if (r.includes("EXEC") || r.includes("DIRECTOR") || r.includes("CEO")) return "executive";
  if (r.includes("MANAGER") || r.includes("LEAD") || r.includes("SUPERVISOR")) return "manager";
  return "employee";
}

// The caller must hold a session the API accepts. The token stays in its httpOnly cookie; the API verifies it.
async function hasValidSession(req: NextRequest): Promise<{ token: string; audience: HelpAudience } | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE}/api/v1/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as { role?: string };
    return { token, audience: mapToHelpAudience(data.role) };
  } catch {
    return null;
  }
}

// Best-effort limit per session, per server instance: 20 model calls a minute.
const RATE_LIMIT = 20;
const RATE_WINDOW_MS = 60_000;
const usage = new Map<string, { count: number; resetAt: number }>();
function withinRateLimit(sessionKey: string): boolean {
  const now = Date.now();
  const entry = usage.get(sessionKey);
  if (!entry || entry.resetAt <= now) {
    if (usage.size > 5000) usage.clear();
    usage.set(sessionKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  entry.count += 1;
  return entry.count <= RATE_LIMIT;
}

type Turn = { role: "user" | "assistant"; content: string };

function parseTurns(body: unknown): Turn[] | null {
  if (!body || typeof body !== "object" || !Array.isArray((body as { messages?: unknown }).messages)) return null;
  const raw = (body as { messages: unknown[] }).messages.slice(-MAX_MESSAGES);
  const turns: Turn[] = [];
  for (const m of raw) {
    if (!m || typeof m !== "object") return null;
    const { role, content } = m as { role?: unknown; content?: unknown };
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const text = content.trim();
    if (!text || text.length > MAX_CHARS) return null;
    turns.push({ role, content: text });
  }
  // The conversation must start and end with the user's turn.
  if (turns.length === 0 || turns[0].role !== "user" || turns[turns.length - 1].role !== "user") return null;
  return turns;
}

function getLocalDedeAnswer(query: string, audience: HelpAudience = "employee"): string {
  return retrieveDedeHelp(query, audience).answer;
}

export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  const turns = parseTurns(body);
  if (!turns) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const lastUserTurn = turns[turns.length - 1];

  // Only signed-in staff reach the model. Demo mode (no real sign-in) gets the built-in answers only.
  const session = await hasValidSession(req);
  if (!session) {
    if (DEMO_LOGIN) return NextResponse.json({ reply: getLocalDedeAnswer(lastUserTurn.content, "manager") });
    return NextResponse.json({ error: "Please sign in to use Dede." }, { status: 401 });
  }
  if (!withinRateLimit(session.token)) {
    return NextResponse.json({ error: "Dede is getting a lot of questions. Try again in a minute." }, { status: 429 });
  }

  const retrieval = retrieveDedeHelp(lastUserTurn.content, session.audience);
  if (retrieval.confidence === "permission_denied" || retrieval.confidence === "disambiguate") {
    return NextResponse.json({ reply: retrieval.answer }, { headers: { "Cache-Control": "no-store" } });
  }

  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return NextResponse.json({ reply: retrieval.answer });
  }

  const groundedPrompt = retrieval.article
    ? `${SYSTEM_PROMPT}\n\nAuthoritative Help Article (${retrieval.article.article_id} — ${retrieval.article.title}):\n${retrieval.answer}\n\nUser Role: ${session.audience}. Cite the article title/ID in your response and never invent features.`
    : `${SYSTEM_PROMPT}\n\nUser Role: ${session.audience}.`;

  let reply = "";
  let lastError = "";
  for (const model of FALLBACK_MODELS) {
    try {
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model, max_tokens: 600, system: groundedPrompt, messages: turns }),
        cache: "no-store",
      });
      if (upstream.ok) {
        const data = (await upstream.json().catch(() => ({}))) as { content?: { type: string; text?: string }[] };
        reply = (data.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("").trim();
        if (reply) break;
      } else {
        const errText = await upstream.text().catch(() => "");
        lastError = `${model}: HTTP ${upstream.status} - ${errText}`;
        console.warn(`Anthropic error: ${lastError}`);
      }
    } catch (e) {
      lastError = `${model}: fetch error ${e instanceof Error ? e.message : String(e)}`;
      console.warn(`Anthropic fetch exception: ${lastError}`);
    }
  }

  if (!reply) {
    reply = retrieval.answer;
  }

  return NextResponse.json(
    { reply },
    { headers: { "Cache-Control": "no-store" } }
  );
}
