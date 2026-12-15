// Building blocks for a separate ScoReviewHR instance on Cloudflare (a client trial, for example).
// Every Cloudflare resource an instance owns carries the instance name as a suffix, so an instance can
// never reuse, or overwrite, the live Workers, queues, buckets or database. See deploy/README.md.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Names the live deployment uses. An instance may never produce one of them. */
export const LIVE_NAMES = Object.freeze([
  "hr-api",
  "hr-jobs",
  "hr-frontend",
  "bscscoreview",
  "bscscoreview-staging",
  "hr-jobs-queue",
  "hr-jobs-dlq",
  "scoreview-docs",
  "performance-review-workflow",
  "hr-db",
]);

const RESERVED_INSTANCES = new Set(["live", "prod", "production", "main", "default", "www"]);
const INSTANCE_RE = /^[a-z][a-z0-9-]{1,19}$/;
const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export const CRONS = Object.freeze(["0 * * * *", "0 6 * * *", "0 8 * * *", "0 9 * * 1"]);

export function assertInstanceName(name) {
  if (typeof name !== "string" || !INSTANCE_RE.test(name) || name.endsWith("-")) {
    throw new Error(`instance name must be 2-20 lowercase letters, digits or dashes, starting with a letter: ${name}`);
  }
  if (RESERVED_INSTANCES.has(name)) throw new Error(`"${name}" is reserved for the live deployment`);
}

/** Resource names for one instance. */
export function resourceNames(instance) {
  assertInstanceName(instance);
  const s = `-${instance}`;
  const names = {
    api: `hr-api${s}`,
    jobs: `hr-jobs${s}`,
    kv: `hr-sessions${s}`,
    bucket: `scoreview-docs${s}`,
    queue: `hr-jobs-queue${s}`,
    dlq: `hr-jobs-dlq${s}`,
    workflow: `performance-review-workflow${s}`,
    hyperdrive: `hr-db${s}`,
  };
  for (const n of Object.values(names)) {
    if (LIVE_NAMES.includes(n)) throw new Error(`refusing a live resource name: ${n}`);
  }
  return names;
}

/** Reads and checks deploy/instances/<instance>.json. */
export function loadInstanceConfig(root, instance) {
  assertInstanceName(instance);
  const cfg = JSON.parse(readFileSync(join(root, "deploy", "instances", `${instance}.json`), "utf8"));
  if (cfg.instance !== instance) throw new Error(`deploy/instances/${instance}.json names instance "${cfg.instance}"`);
  for (const key of ["frontendDomain", "apiDomain"]) {
    if (!DOMAIN_RE.test(String(cfg[key] ?? ""))) throw new Error(`${key} is not a valid host name: ${cfg[key]}`);
  }
  if (cfg.frontendDomain === cfg.apiDomain) throw new Error("frontendDomain and apiDomain must differ");
  if (!/^[a-z0-9][a-z0-9-]{0,57}$/.test(String(cfg.pagesProject ?? ""))) throw new Error("pagesProject is not a valid Pages project name");
  if (LIVE_NAMES.includes(cfg.pagesProject)) throw new Error(`pagesProject "${cfg.pagesProject}" is the live site`);
  for (const live of ["bscscoreview.com", "www.bscscoreview.com"]) {
    if ([cfg.frontendDomain, cfg.apiDomain].includes(live)) throw new Error(`${live} belongs to the live site`);
  }
  if (!["resend", "postmark"].includes(cfg.mail?.provider)) throw new Error("mail.provider must be resend or postmark");
  if (!cfg.mail?.from) throw new Error("mail.from is required");
  if (!cfg.frontend?.enabledModules || cfg.frontend.enabledModules.trim() === "all") {
    throw new Error("frontend.enabledModules must be an explicit list for a client instance, not all");
  }
  return cfg;
}

const COMPAT = { compatibility_date: "2026-11-03", compatibility_flags: ["nodejs_compat"] };

/**
 * Wrangler configs for the API and jobs Workers. The frontend is a Pages project (cfg.pagesProject). `ids` holds the Cloudflare ids looked up or created by
 * provisioning: { kvId, hyperdriveId }. Paths are relative to each app folder, where the files are written.
 */
export function renderWranglerConfigs(instance, cfg, ids) {
  const n = resourceNames(instance);
  if (!ids?.kvId || !ids?.hyperdriveId) throw new Error("kvId and hyperdriveId are required");
  const workflow = { name: n.workflow, binding: "REVIEW_WORKFLOW", class_name: "PerformanceReviewWorkflow" };
  const jobs = {
    name: n.jobs,
    main: "src/index.ts",
    ...COMPAT,
    observability: { enabled: true },
    workers_dev: false,
    hyperdrive: [{ binding: "HYPERDRIVE", id: ids.hyperdriveId }],
    kv_namespaces: [{ binding: "SESSIONS", id: ids.kvId }],
    queues: {
      consumers: [
        { queue: n.queue, max_batch_size: 10, max_batch_timeout: 5, dead_letter_queue: n.dlq, max_retries: 3 },
      ],
    },
    // The jobs Worker hosts the review workflow; the API only starts it (script_name below).
    workflows: [workflow],
    triggers: { crons: [...CRONS] },
  };
  const api = {
    name: n.api,
    main: "src/index.ts",
    ...COMPAT,
    observability: { enabled: true },
    workers_dev: false,
    routes: [{ pattern: cfg.apiDomain, custom_domain: true }],
    hyperdrive: [{ binding: "HYPERDRIVE", id: ids.hyperdriveId }],
    r2_buckets: [{ binding: "DOCS", bucket_name: n.bucket }],
    kv_namespaces: [{ binding: "SESSIONS", id: ids.kvId }],
    queues: { producers: [{ queue: n.queue, binding: "JOBS_QUEUE" }] },
    workflows: [{ ...workflow, script_name: n.jobs }],
    vars: {
      FRONTEND_URL: `https://${cfg.frontendDomain}`,
      MAIL_PROVIDER: cfg.mail.provider,
      MAIL_FROM: cfg.mail.from,
    },
  };
  return { api, jobs };
}

/** Build-time variables for the frontend (Next.js inlines NEXT_PUBLIC_* at build). */
export function frontendBuildEnv(cfg) {
  return {
    NEXT_PUBLIC_API_URL: `https://${cfg.apiDomain}`,
    NEXT_PUBLIC_ENABLED_MODULES: cfg.frontend.enabledModules,
    NEXT_PUBLIC_ENABLED_FEATURES: cfg.frontend.enabledFeatures ?? "",
    NEXT_PUBLIC_SHELL: cfg.frontend.shell ?? "plain",
    NEXT_PUBLIC_DEMO_LOGIN: "",
  };
}

/** Splits a postgres:// URL into Hyperdrive's origin fields. */
export function hyperdriveOrigin(databaseUrl) {
  const u = new URL(databaseUrl);
  if (!["postgres:", "postgresql:"].includes(u.protocol)) throw new Error("DATABASE_URL must be a postgres:// URL");
  const database = decodeURIComponent(u.pathname.replace(/^\//, ""));
  if (!u.hostname || !u.username || !u.password || !database) {
    throw new Error("DATABASE_URL needs host, user, password and database");
  }
  return {
    scheme: "postgres",
    host: u.hostname,
    port: Number(u.port || 5432),
    database,
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
  };
}

// ---------------------------------------------------------------------------------------------
// Database: schema, migrations and first admin, for an instance's own (new) database only.
// ---------------------------------------------------------------------------------------------

export const MIGRATIONS_TABLE = "instance_migrations";

export function migrationFiles(root) {
  return readdirSync(join(root, "db", "migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
}

/**
 * Brings an instance database up to date. Refuses a database that already holds ScoReview tables but no
 * migration ledger, because that is the live database (or one set up by hand), which this must never touch.
 * On a new database it loads db/schema.sql, every migration in order, and removes the Senrab sample
 * organisation that migration 0024 inserts. Returns the migrations applied in this run.
 */
export async function migrateDatabase(sql, root, log = () => {}) {
  const [{ ledger }] = await sql`SELECT to_regclass(${MIGRATIONS_TABLE}) IS NOT NULL AS ledger`;
  const [{ app }] = await sql`SELECT to_regclass('companies') IS NOT NULL AS app`;
  if (app && !ledger) {
    throw new Error(
      "this database already has ScoReview tables but no instance ledger. It may be the live database; refusing to touch it."
    );
  }
  const fresh = !ledger;
  if (fresh) {
    log("new database: loading db/schema.sql");
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(root, "db", "schema.sql"), "utf8"));
      await tx.unsafe(`CREATE TABLE ${MIGRATIONS_TABLE} (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`);
    });
  }
  const done = new Set((await sql.unsafe(`SELECT name FROM ${MIGRATIONS_TABLE}`)).map((r) => r.name));
  const applied = [];
  for (const file of migrationFiles(root)) {
    if (done.has(file)) continue;
    log(`applying ${file}`);
    await sql.begin(async (tx) => {
      await tx.unsafe(readFileSync(join(root, "db", "migrations", file), "utf8"));
      await tx.unsafe(`INSERT INTO ${MIGRATIONS_TABLE} (name) VALUES ($1)`, [file]);
    });
    applied.push(file);
  }
  if (fresh) {
    // Migration 0024 seeds a sample "Senrab ConsulTech" organisation. A client instance starts without it.
    await sql.begin(async (tx) => {
      await tx.unsafe("DELETE FROM arch_role");
      await tx.unsafe("DELETE FROM job_family");
      await tx.unsafe("DELETE FROM org_unit");
      await tx.unsafe("DELETE FROM company WHERE id = 'COMP-SENRAB-GH'");
    });
    log("removed the Senrab sample organisation");
  }
  return applied;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Creates the client company and its first HR admin, once. Does nothing if the database already has
 * an employee, so a re-run can never add a second admin or change an existing one.
 */
export async function bootstrapCompany(sql, input) {
  const company = String(input.companyName ?? "").trim();
  const email = String(input.adminEmail ?? "").trim().toLowerCase();
  const first = String(input.adminFirstName ?? "").trim();
  const last = String(input.adminLastName ?? "").trim();
  const country = String(input.country ?? "GH").trim().toUpperCase();
  if (!company || !first || !last) throw new Error("company name and admin first and last name are required");
  if (!EMAIL_RE.test(email)) throw new Error("admin email is not valid");
  if (!/^[A-Z]{2}$/.test(country)) throw new Error("country must be a two-letter code");

  return sql.begin(async (tx) => {
    const [{ count }] = await tx`SELECT count(*)::int AS count FROM employees`;
    if (count > 0) return { created: false };
    const [c] = await tx`INSERT INTO companies (name, country) VALUES (${company}, ${country}) RETURNING id`;
    const [e] = await tx`
      INSERT INTO employees (company_id, first_name, last_name, email, role, access_role)
      VALUES (${c.id}, ${first}, ${last}, ${email}, 'HR Administrator', 'hr_admin')
      RETURNING id`;
    return { created: true, companyId: c.id, employeeId: e.id };
  });
}
