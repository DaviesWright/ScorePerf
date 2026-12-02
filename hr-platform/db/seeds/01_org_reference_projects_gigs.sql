-- ==============================================================================
-- Seed 01: Shared Organisational Reference, Projects & Gigs (Additive & Idempotent)
-- Target Population: Initial 54 employees (id 5..58, company_id = 1)
-- Preservation Guarantee:
--   - Does NOT delete, rename, or alter existing 54 employees or 3 projects (id 3,4,5)
--   - Does NOT overwrite existing reporting_lines or populated project fields
--   - Keeps Projects and Gigs as distinct entities
-- ==============================================================================

BEGIN;

-- 1. Ensure distinct Gigs & Gig Assignments tables exist
CREATE TABLE IF NOT EXISTS gigs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  code VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  requesting_department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
  owner_employee_id INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  required_competencies TEXT NOT NULL DEFAULT '',
  start_date DATE NOT NULL,
  completion_date DATE NOT NULL,
  expected_deliverables TEXT NOT NULL DEFAULT '',
  estimated_hours NUMERIC(6, 2) NOT NULL DEFAULT 24,
  actual_hours NUMERIC(6, 2) NOT NULL DEFAULT 0,
  priority VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  status VARCHAR(24) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  completion_assessment TEXT NULL,
  requester_feedback TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (company_id, code)
);

CREATE TABLE IF NOT EXISTS gig_assignments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  gig_id INTEGER NOT NULL REFERENCES gigs(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  role VARCHAR(64) NOT NULL DEFAULT 'Contributor',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (gig_id, employee_id)
);

-- 2. Add missing reporting_lines for initial 54 employees (id 5..58) without altering existing lines
INSERT INTO reporting_lines (company_id, employee_id, manager_id, kind)
SELECT 1, e.id,
  COALESCE(
    (SELECT m.id FROM employees m WHERE m.company_id = 1 AND m.department_id = e.department_id AND m.id BETWEEN 5 AND 58 AND m.id <> e.id AND (LOWER(m.role) LIKE '%manager%' OR LOWER(m.role) LIKE '%head%' OR LOWER(m.role) LIKE '%executive%' OR LOWER(m.role) LIKE '%admin%') ORDER BY m.id ASC LIMIT 1),
    5
  ),
  'solid'
FROM employees e
WHERE e.company_id = 1
  AND e.id BETWEEN 5 AND 58
  AND e.id <> 5
  AND NOT EXISTS (
    SELECT 1 FROM reporting_lines rl WHERE rl.company_id = 1 AND rl.employee_id = e.id AND rl.kind = 'solid'
  )
ON CONFLICT DO NOTHING;

-- 3. Missing-field-only enrichment on existing 3 projects (id 3, 4, 5)
UPDATE projects SET owner_employee_id = COALESCE(owner_employee_id, 9),  department_id = COALESCE(department_id, 6)  WHERE id = 3 AND company_id = 1;
UPDATE projects SET owner_employee_id = COALESCE(owner_employee_id, 7),  department_id = COALESCE(department_id, 10) WHERE id = 4 AND company_id = 1;
UPDATE projects SET owner_employee_id = COALESCE(owner_employee_id, 10), department_id = COALESCE(department_id, 6)  WHERE id = 5 AND company_id = 1;

-- 4. Additive 8 Illustrative Projects (idempotent via source_system + source_ref)
INSERT INTO projects (company_id, name, description, status, owner_employee_id, department_id, source_system, source_ref, start_date, target_end_date, last_synced_at, is_archived)
VALUES
  (1, 'HR Digital Transformation', 'Modernise employee self-service, digital personnel files, and automated onboarding.', 'on_track', 5, 9, 'seed_v1', 'SEED-PROJ-01', '2026-01-15', '2026-12-20', NOW(), FALSE),
  (1, 'Core Banking Modernisation', 'Migrate legacy settlement ledgers and API gateways to cloud-native architecture.', 'on_track', 9, 6, 'seed_v1', 'SEED-PROJ-02', '2026-02-01', '2027-03-31', NOW(), FALSE),
  (1, 'Regulatory Compliance Enhancement', 'Strengthen BoG/DPA statutory controls, audit logging, and quarterly compliance reporting.', 'at_risk', 8, 10, 'seed_v1', 'SEED-PROJ-03', '2026-03-01', '2026-12-15', NOW(), FALSE),
  (1, 'Customer Experience Improvement', 'Reduce client onboarding turnaround and deploy NPS feedback loops.', 'not_started', 15, 11, 'seed_v1', 'SEED-PROJ-04', '2027-01-10', '2027-06-30', NOW(), FALSE),
  (1, 'Enterprise Process Optimisation', 'Standardise cross-practice delivery playbooks and SLA governance.', 'on_track', 12, 7, 'seed_v1', 'SEED-PROJ-05', '2026-04-01', '2026-12-31', NOW(), FALSE),
  (1, 'Financial Reporting Automation', 'Automate monthly trial balance consolidation and statutory IFRS reporting.', 'complete', 18, 10, 'seed_v1', 'SEED-PROJ-06', '2026-01-05', '2026-09-30', NOW(), FALSE),
  (1, 'Talent Management Implementation', 'Roll out 9-Box talent calibration, succession plans, and development tracking.', 'on_track', 5, 9, 'seed_v1', 'SEED-PROJ-07', '2026-05-01', '2027-02-28', NOW(), FALSE),
  (1, 'Cybersecurity Improvement Programme', 'Zero-trust identity hardening, SOC2 readiness, and vulnerability scanning.', 'not_started', 11, 6, 'seed_v1', 'SEED-PROJ-08', '2027-01-15', '2027-07-31', NOW(), FALSE)
ON CONFLICT (company_id, source_system, source_ref) WHERE source_system IS NOT NULL AND source_ref IS NOT NULL
DO NOTHING;

-- 5. Project Deliverables, Assignments & Sprints for existing + new projects
WITH proj_list AS (
  SELECT id, name, owner_employee_id, ROW_NUMBER() OVER (ORDER BY id) AS rn
  FROM projects WHERE company_id = 1 AND COALESCE(is_archived, FALSE) = FALSE
)
INSERT INTO project_deliverables (company_id, project_id, title, description, owner_employee_id, due_date, status, completion_pct, source_ref, last_synced_at, is_archived)
SELECT
  1,
  p.id,
  v.title,
  v.descr,
  COALESCE(p.owner_employee_id, 5 + (p.rn::int % 50)),
  v.due_date::date,
  v.status,
  v.pct,
  'SEED-DELIV-' || p.id || '-' || v.seq,
  NOW(),
  FALSE
FROM proj_list p
CROSS JOIN (VALUES
  (1, 'Discovery & Baseline Sign-off', 'Stakeholder requirements, baseline metrics, and architecture approval.', '2026-06-30', 'done', 100),
  (2, 'Core Build & Integration', 'Primary implementation, API wiring, and security review.', '2026-12-18', 'in_progress', 55),
  (3, 'User Acceptance & Rollout', 'UAT sign-off, training materials, and production handover.', '2027-01-31', 'not_started', 0)
) AS v(seq, title, descr, due_date, status, pct)
ON CONFLICT (company_id, project_id, source_ref) WHERE source_ref IS NOT NULL
DO NOTHING;

-- Assign 2 employees per deliverable from initial 54 employees (id 5..58)
INSERT INTO deliverable_assignments (company_id, deliverable_id, employee_id, role)
SELECT 1, d.id, 5 + ((d.id * 3) % 54), 'responsible'
FROM project_deliverables d
WHERE d.company_id = 1 AND d.source_ref LIKE 'SEED-DELIV-%'
ON CONFLICT (deliverable_id, employee_id, role) DO NOTHING;

INSERT INTO deliverable_assignments (company_id, deliverable_id, employee_id, role)
SELECT 1, d.id, 5 + ((d.id * 7 + 1) % 54), 'contributor'
FROM project_deliverables d
WHERE d.company_id = 1 AND d.source_ref LIKE 'SEED-DELIV-%'
  AND (5 + ((d.id * 7 + 1) % 54)) <> (5 + ((d.id * 3) % 54))
ON CONFLICT (deliverable_id, employee_id, role) DO NOTHING;

-- Sprints & Sprint Allocations
INSERT INTO project_sprints (company_id, project_id, name, start_date, end_date, source_ref, last_synced_at, is_archived)
SELECT 1, p.id, 'Sprint 2026-Q4A', '2026-11-16', '2026-11-30', 'SEED-SPR-' || p.id || '-1', NOW(), FALSE
FROM projects p WHERE p.company_id = 1
ON CONFLICT (company_id, project_id, source_ref) WHERE source_ref IS NOT NULL DO NOTHING;

INSERT INTO project_sprints (company_id, project_id, name, start_date, end_date, source_ref, last_synced_at, is_archived)
SELECT 1, p.id, 'Sprint 2026-Q4B', '2026-12-01', '2026-12-15', 'SEED-SPR-' || p.id || '-2', NOW(), FALSE
FROM projects p WHERE p.company_id = 1
ON CONFLICT (company_id, project_id, source_ref) WHERE source_ref IS NOT NULL DO NOTHING;

INSERT INTO sprint_allocations (company_id, sprint_id, employee_id, deliverable_id, allocation_pct)
SELECT 1, s.id, da.employee_id, d.id, 40
FROM project_sprints s
JOIN project_deliverables d ON d.project_id = s.project_id AND d.company_id = 1
JOIN deliverable_assignments da ON da.deliverable_id = d.id AND da.role = 'responsible'
WHERE s.company_id = 1 AND s.source_ref LIKE 'SEED-SPR-%-2'
ON CONFLICT (sprint_id, employee_id, deliverable_id) DO NOTHING;

-- 6. Seed 10 Distinct Gigs & Gig Assignments (idempotent via company_id + code)
INSERT INTO gigs (company_id, code, title, description, requesting_department_id, owner_employee_id, required_competencies, start_date, completion_date, expected_deliverables, estimated_hours, actual_hours, priority, status, completion_assessment, requester_feedback)
VALUES
  (1, 'GIG-001', 'HR Policy Review', 'Annual statutory review of employee handbook and hybrid work policy.', 9, 5, 'HR Compliance, Policy Drafting', '2026-09-01', '2026-10-15', 'Updated handbook and compliance sign-off memo', 32, 30, 'high', 'completed', 'Delivered ahead of schedule with zero audit findings.', 'Thorough and clear policy updates.'),
  (1, 'GIG-002', 'Data Migration Exercise', 'Cleanse and validate legacy HR records prior to Neon cutover.', 6, 10, 'SQL, Data Quality, ETL', '2026-10-01', '2026-12-10', 'Reconciliation report and zero-loss migration script', 48, 36, 'critical', 'in_progress', NULL, NULL),
  (1, 'GIG-003', 'Regulatory Documentation Review', 'Compile Ghana Data Protection Act 843 evidence pack.', 10, 8, 'Risk & Compliance, Documentation', '2026-10-15', '2026-12-20', 'Completed DPA 843 evidence binder', 24, 14, 'high', 'in_progress', NULL, NULL),
  (1, 'GIG-004', 'Payroll Reconciliation', 'Reconcile Q3 statutory PAYE/SSNIT schedules against general ledger.', 10, 18, 'Payroll, Accounting', '2026-09-15', '2026-10-05', 'Signed Q3 payroll reconciliation sign-off', 20, 20, 'high', 'completed', '100% balanced to the pesewa.', 'Accurate and timely.'),
  (1, 'GIG-005', 'Customer Experience Assessment', 'Conduct client pulse interviews across top 15 enterprise accounts.', 11, 15, 'Client Relations, Qualitative Analysis', '2026-11-01', '2026-12-22', 'CX Insights Deck & Action Plan', 28, 12, 'medium', 'in_progress', NULL, NULL),
  (1, 'GIG-006', 'Recruitment Campaign', 'Coordinate graduate analyst assessment centre for Q1 intake.', 9, 6, 'Talent Acquisition, Interviewing', '2026-11-10', '2027-01-20', 'Shortlist of 12 vetted candidates', 40, 10, 'medium', 'in_progress', NULL, NULL),
  (1, 'GIG-007', 'System Testing', 'Execute regression suite for 1:1 Actions and PM Dashboard release.', 6, 11, 'QA Automation, Playwright', '2026-11-20', '2026-12-12', 'Signed QA release checklist', 24, 18, 'high', 'in_progress', NULL, NULL),
  (1, 'GIG-008', 'Process Documentation', 'Document SOPs for cross-entity employee redeployment.', 7, 12, 'Process Mapping, Technical Writing', '2026-08-01', '2026-09-10', 'Published SOP library', 16, 16, 'low', 'completed', 'Adopted across Ghana and UK practices.', 'Very clear flowcharts.'),
  (1, 'GIG-009', 'Internal Audit Support', 'Assist internal audit with leave accrual and encashment sampling.', 10, 19, 'Audit, Reconciliation', '2026-11-25', '2026-12-18', 'Audit sampling workbook', 20, 4, 'medium', 'open', NULL, NULL),
  (1, 'GIG-010', 'Training Facilitation', 'Deliver OKR & MBO calibration workshop for line managers.', 9, 5, 'Facilitation, Performance Management', '2026-10-05', '2026-10-25', 'Workshop slides and attendance log', 16, 16, 'medium', 'completed', '94% manager satisfaction score.', 'Practical and engaging session.')
ON CONFLICT (company_id, code) DO NOTHING;

INSERT INTO gig_assignments (company_id, gig_id, employee_id, role)
SELECT 1, g.id, 5 + ((g.id * 5) % 54), 'Lead'
FROM gigs g WHERE g.company_id = 1
ON CONFLICT (gig_id, employee_id) DO NOTHING;

INSERT INTO gig_assignments (company_id, gig_id, employee_id, role)
SELECT 1, g.id, 5 + ((g.id * 5 + 3) % 54), 'Contributor'
FROM gigs g WHERE g.company_id = 1
ON CONFLICT (gig_id, employee_id) DO NOTHING;

-- 7. Additive Leave Types (preserving existing id 1, 2, 3) & Ghana Public Holidays
INSERT INTO leave_types (company_id, name, default_days, is_carry_forward, is_active, requires_evidence, approval_chain, carry_forward_limit)
SELECT 1, v.name, v.days, v.cf, TRUE, v.ev, v.chain, v.cfl
FROM (VALUES
  ('Maternity Leave', 84, FALSE, TRUE, 'manager_then_hr', NULL::integer),
  ('Paternity Leave', 10, FALSE, TRUE, 'manager_then_hr', NULL::integer),
  ('Compassionate Leave', 5, FALSE, TRUE, 'manager', NULL::integer),
  ('Study Leave', 10, FALSE, TRUE, 'manager_then_hr', NULL::integer),
  ('Unpaid Leave', 30, FALSE, FALSE, 'manager_then_hr', NULL::integer),
  ('Casual/Personal Leave', 5, FALSE, FALSE, 'manager', NULL::integer),
  ('Special Leave', 5, FALSE, TRUE, 'manager_then_hr', NULL::integer)
) AS v(name, days, cf, ev, chain, cfl)
WHERE NOT EXISTS (SELECT 1 FROM leave_types lt WHERE lt.company_id = 1 AND LOWER(lt.name) = LOWER(v.name));

INSERT INTO company_holidays (company_id, name, holiday_date)
SELECT 1, v.name, v.hdate::date
FROM (VALUES
  ('New Year''s Day', '2026-01-01'),
  ('Constitution Day', '2026-01-07'),
  ('Independence Day', '2026-03-06'),
  ('Good Friday', '2026-04-03'),
  ('Easter Monday', '2026-04-06'),
  ('May Day (Workers'' Day)', '2026-05-01'),
  ('African Union Day', '2026-05-25'),
  ('Republic Day', '2026-07-01'),
  ('Founders'' Day', '2026-08-04'),
  ('Kwame Nkrumah Memorial Day', '2026-09-21'),
  ('Farmers'' Day', '2026-12-04'),
  ('Christmas Day', '2026-12-25'),
  ('Boxing Day', '2026-12-26')
) AS v(name, hdate)
WHERE NOT EXISTS (SELECT 1 FROM company_holidays ch WHERE ch.company_id = 1 AND ch.holiday_date = v.hdate::date);

COMMIT;
