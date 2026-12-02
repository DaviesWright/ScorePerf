# ScoReviewHR — Detailed Platform Review & Delivery Status

**Date:** 2026-11-18  
**Repository Branch:** `main-custom`  
**Staging URL:** `https://staging.bscscoreview.com/` (`bscscoreview-staging` Cloudflare Pages)  
**API Worker URL:** `https://hr-api.davieswrightgh.workers.dev`  
**Database:** Neon PostgreSQL (`ep-steep-bonus-zak8wuuy.c-2.eu-west-2.aws.neon.tech/neondb`)

---

## 1. Tech Stack

| Layer | Technology / Library | Purpose & Notes |
| :--- | :--- | :--- |
| **Frontend Framework** | Next.js `15.5.28` (App Router), React, TypeScript `5.7.3` | Server-rendered & dynamic routes (`/`, `/ess`, `/mss`, `/hrms`, `/login`, `/api/*`). |
| **Cloudflare Frontend Adapter** | `@opennextjs/cloudflare` `1.20.15`, `wrangler` `4.157.0` | Compiles Next.js app into a Cloudflare Pages worker (`bscscoreview-staging`). |
| **Design System** | Custom Tokens (`tokens.ts`), `Icons.tsx`, `Badge.tsx`, `Button.tsx`, `DataTable.tsx`, `SlideOver.tsx` | Unified typography, surface accents (`ESS` mint, `MSS` gold/indigo, `HRMS` sky/slate), `#0D3B33` dark forest green rail. |
| **Backend API** | Hono `4.13.16`, `@hono/zod-validator` `0.4.3`, Zod `3.24.2` | Edge API worker (`hr-api`) with JWT auth, RBAC middleware, and transactional handlers. |
| **Background Jobs & Workflows** | Cloudflare Queues (`hr-jobs-queue`), Cloudflare Workflows (`PerformanceReviewWorkflow`), `hr-jobs` worker | Asynchronous queue processing and review workflow orchestration. |
| **Database & Pooling** | Neon PostgreSQL, Cloudflare Hyperdrive (`HYPERDRIVE`), `postgres` `3.4.5` | Relational persistence with migrations `0001`–`0026` and seed `0025`. |
| **KV & Object Storage** | Cloudflare KV (`SESSIONS`), Cloudflare R2 (`scoreview-docs`) | Session/magic-link token store and PDF/evidence document storage. |
| **Shared Domain Packages** | `@hr-platform/shared` (`packages/shared`) | Pure TypeScript domain engines (`performanceEngine.ts`, `leave.ts`, `leaveLedger.ts`, `leavePlan.ts`, `objectives.ts`, `strategy.ts`, `assets.ts`, `schemas.ts`). |
| **Testing & Verification** | Node.js built-in test runner (`node --test`), `tsc --noEmit` | 144 unit/integration tests in `hr-api` + static TypeScript verification. |

---

## 2. Delivery Status Overview

### 2.1 Built & Deployed (Live on Staging + `hr-api` + Neon DB)

| Domain / Feature | Deployed Components & Evidence | Environment |
| :--- | :--- | :--- |
| **Three-Experience Architecture (`ESS` · `MSS` · `HRMS`)** | `orgCore.ts` (`availableContexts`, `switchContext`, `resolveScope`), `ContextSwitcher.tsx`, `ContextNotice`, `/api/context/switch`, `/ess`, `/mss`, `/hrms` deep-link routes with `403` guard & redirect to `/ess`. | Staging Frontend + Neon (`0024`) |
| **Refined Context-Aware Sidebar v2.0** | Dark forest green (`#0D3B33`) rail in `PlainShell.tsx`, Tier 1 Context Anchor card, dynamic `ESS`/`MSS`/`HRMS` navigation trees (`Organogram` removed from `ESS`), `#2D5A4C` active highlight + `3px` accent bar, live pending approvals badge, collapse mode, mobile drawer. | Staging Frontend |
| **Top Bar & Subsidiary Switcher** | Merged `"Ask or Search with Dede"` (`⌘K`), `ContextSwitcher` pill (`● My Work ESS ▾`), Profile + **Company / Subsidiary** switcher (`Senrab Holdings`, `Senrab UK Ltd`, `Senrab Namibia`) + `Sign out` dropdown. | Staging Frontend |
| **Dedicated Manager Dashboard (`MSS`)** | `TeamDashboardView.tsx` scoped to `resolveScope` subtree (team approvals inbox, team review completion, scoped summary roster). | Staging Frontend |
| **Enterprise Seed Dataset (54 Staff)** | `enterpriseSeedData.ts` + `0025_comprehensive_enterprise_seed.sql`: 8 departments, 18 positions, 54 employees with multi-hat roles, 72 leave requests across 12 months (`2025-12`–`2026-11`), 54 performance records. | Staging Frontend + Neon DB |
| **Organogram & Mini Dashboards** | 5-level navigable `OrganogramView.tsx` (54 staff, Three-Experience tags), `LeaveMiniDashboard.tsx` (12-month seasonal trends + entitlement utilization), `PerformanceMiniDashboard.tsx` (1–5 rating distribution + dept/framework progress). | Staging Frontend |
| **Skills Framework v1.2 & Gig Board** | 20 skills across 5 categories (`skillsFramework.ts`, `SkillsComponents.tsx`, `SkillsMarketplaceView.tsx`), gap analysis, gig fit scoring, `0022_skills_framework_v1_2.sql`. | Staging Frontend + Neon (`0022`) |
| **Enterprise Leave v2.0 & Pre-Submit Attachments** | `leaveEngine.ts` (append-only ledger, working-day calculation), `TimeAndLeaveView.tsx` (5-experience suite), pre-submit file attachment support in `LeaveSimple.tsx` & `MyLeaveScreen.tsx`, `0023_enterprise_leave_v2_master.sql`. | Staging Frontend + `hr-api` + Neon (`0023`) |
| **Performance Core Engine & Canonical DB** | `performanceEngine.ts` (weights, acyclic alignment, Ratio/Gap-to-Target/Staircase/Binary/Milestone scoring, state guards — 144 passing tests), `0026_performance_core_v1.sql`, `/api/v1/performance/goals/*`, `/assessments`, `/calibration/decide` in `hr-api` (`performance-routes.ts`), live DB sync in `MyPerformanceScreen` & `PerformanceManagementView`. | `hr-api` + Neon (`0026`) + Staging Frontend |
| **Link Integrity Audit Fixes** | Fixed `time_and_leave` routing on staging, ESS `request_leave` → `my_leave`, mounted `payslips`, `ProfileMenu` ESS settings route, `AppHeader` notifications dropdown. | Staging Frontend |

---

### 2.2 Built in Repository / DB, Not Yet Deployed or Partially Wired

| Item | Current State | What Remains to Complete Deployment |
| :--- | :--- | :--- |
| **Production Frontend (`hr.bscscoreview.com`)** | All recent commits (`main-custom` through `df079857e`) are deployed to **staging** (`bscscoreview-staging`) only; production deployment was intentionally held back. | Run production Pages deployment when ready for release sign-off. |
| **`hr-jobs` Worker** | `hr-jobs/src/index.ts` exists in the repo, but was not redeployed in this cycle (`wrangler` noted `performance-review-workflow` binding reassignment to `hr-api`). | Align workflow ownership between `hr-api` and `hr-jobs` in `wrangler.jsonc` and deploy `hr-jobs`. |
| **Canonical Performance UI CRUD (`[FE-1]`, `[FE-2]`)** | `MyPerformanceScreen.tsx` and `PerformanceManagementView.tsx` now read live counts/goals from `/api/hr/performance/goals` & `/assessments`, but creation/approval/calibration tabs still retain local React fallback arrays for demo mode. | Replace remaining mock arrays with live mutations (`POST /goals`, `/submit`, `/approve`, `/checkin`, `/calibration/decide`). |
| **Leave v2 Tables (`0023`)** | All `0023` tables (`leave_types_v2`, `leave_policies`, `leave_ledger_transactions`, etc.) are created in Neon DB, while `hr-api` still serves the existing `/api/v1/leave/*` endpoints against the original tables. | Migrate `hr-api` leave handlers to read/write `leave_ledger_transactions` and `leave_policy_versions`. |
| **Company/Subsidiary Backend Scoping** | Subsidiary switcher in `PlainShell.tsx` persists the selected company in `localStorage` (`scoreview_active_company`), but `hr-api` derives `companyId` strictly from the signed session JWT. | Add multi-company membership lookup + `POST /api/context/switch` company claim re-issuance in `hr-api`. |

---

### 2.3 Yet to Be Built

| Area | Specification Reference | Scope Remaining |
| :--- | :--- | :--- |
| **Phase 2 Assessment & Appeals APIs (`[API-3]`)** | Performance Blueprint §5.8, §8.3, §9.4 | `/performance/assessments/{id}/self`, `/manager`, `/peer` (with anonymity masking `PM-015`), `/finalize`, `/appeal`, plus `performance_review_letters` generation. |
| **BSC Strategy Map & Initiatives** | Performance Blueprint §4.1, §5.4 | Visual cause-and-effect Strategy Map canvas and `/api/v1/performance/bsc/*` endpoints + `performance_cycle_label_snapshots` population at cycle open (D7). |
| **OKR & MBO Deep Endpoints** | Performance Blueprint §4.2, §4.3, §5.5, §5.6 | `/api/v1/performance/okr/*` (quarterly close-out retrospective) and `/api/v1/performance/mbo/*` (`JOINT_AGREED` co-sign). |
| **Phase 3 Development, Succession & Reward Hand-off** | Performance Blueprint §5.9, §8.4, `PM-016` | `performance_development_plans`, `performance_succession_links`, `performance_reward_handoffs` tables + Reward/Finance-gated endpoints. |
| **Performance Scheduled Jobs (`[JOBS-1]`)** | Performance Blueprint §11.2 | Automated stage transitions, OKR check-in overdue nudges, assessment window reminders, appeal window enforcement, and report snapshots in `hr-jobs`. |
| **Analytics & Fairness Report Endpoints** | Performance Blueprint §5.11, §9.7 | `GET /api/v1/performance/reports/{reportKey}` (Goal Quality / SMART compliance, Calibration Shift, Fairness & Bias analytics with small-group suppression). |
| **Phase 4 Intelligence (AI)** | Performance Blueprint §1.3, §16 | Human-reviewed AI goal drafting, review summarization, predictive performance risk, and rating anomaly detection. |
| **Default Context Profile Setting** | Context Switching Spec `FR-CTX-012` | Profile setting allowing users to pick their default landing context (`ESS` / `MSS` / `HRMS`). |
| **Server-Side Context Token Middleware** | Context Switching Spec `FR-CTX-007`, `VAL-CTX-002` | Enforce `scoreview_context_token` validation and org-graph scope re-resolution inside `hr-api` middleware (currently enforced in Next.js `/api/context/switch` + frontend `orgCore.ts`). |

---

## 3. Dropped & Replaced Items

| Original Item | Status | Replacement / Rationale |
| :--- | :--- | :--- |
| **"Competency" Terminology & Tables** | **Replaced** | Replaced across UI, API, and DB (`0022`) with **"Skill"** (`Skills Framework`, `Skill Review`, `Skill Gap`, `skill_id`) to unify Performance and the Skills & Gig Board. |
| **Hybrid Multi-Framework-Per-Cycle Mode (Blueprint §4.4)** | **Dropped (for v1)** | Replaced by locked architectural guardrail **D1**: **one framework per cycle** and **one active cycle per company** (`idx_one_active_cycle_per_company` in `0026`). |
| **"My Self-Service" Collapsible Sidebar Folder** | **Replaced** | Replaced by **Tier 1 Context Anchor** (`My Work (ESS)` / `My Team (MSS)` / `HR Workspace (HRMS)`) in Sidebar v2.0 (`PlainShell.tsx`). |
| **Organogram in ESS Sidebar** | **Dropped (from ESS)** | Removed from `ESS` navigation to enforce the ESS "no directory browsing" boundary; retained in `MSS` (`Team Hierarchy`) and `HRMS` (`Organogram & Reporting Lines`). |
| **"Dashboard" Module Label** | **Replaced** | Renamed to **"ScoReview Console"** across `PlainShell.tsx`, `AppSidebar.tsx`, `EnterpriseAppShell.tsx`, and `CommandCentreView.tsx`. |
| **Legacy `LeaveSimple` View on Staging** | **Replaced** | Replaced by `TimeAndLeaveView.tsx` (5-experience suite) + `LeaveMiniDashboard.tsx` on staging so managers/HR access full workflows. |
| **Separate Search Bar + `Ask Dede` Button + Duplicate Role Label** | **Replaced** | Merged into **"Ask or Search with Dede"** (`⌘K`), merged `ContextBadge` into `ContextSwitcher`, removed duplicate `"Employee (self-service)"` text, and added Profile + Subsidiary Switcher + Sign out menu. |
| **Post-Submission-Only Leave Evidence** | **Replaced** | Replaced by pre-submission file attachment inputs directly in the leave application forms (`LeaveSimple.tsx` and `MyLeaveScreen.tsx`). |
| **Direct `leave_types` Overwrite in `0023`** | **Replaced** | Scoped `0023_enterprise_leave_v2_master.sql` table to `leave_types_v2` to preserve backward compatibility with the existing integer-keyed `leave_types` table in Neon DB. |
