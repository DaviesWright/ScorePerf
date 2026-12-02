-- ==============================================================================
-- Seed 02: Performance Management Enhancement (Additive & Idempotent)
-- Target Population: Initial 54 employees (id 5..58, company_id = 1)
-- Covers:
--   - Framework Profiles & Versions (OKR, MBO, BSC)
--   - 150-KPI Library across 7 departments
--   - Organisational, Departmental, and Individual Goals + Measures + Updates
--   - Self-Assessments, Manager Assessments, Completed/In-Progress/Pending Appraisals
--   - 5 Calibration/Moderation Cases & Appeals
--   - Deliverable <-> Goal Links connecting Projects to KRs
-- ==============================================================================

BEGIN;

-- 1. Framework Profiles & Versions (OKR, MBO, BSC)
INSERT INTO performance_framework_profiles (id, tenant_id, framework_type, name, active_version_id, status, created_by)
VALUES
  ('PFP-OKR', '1', 'OKR', 'Objectives & Key Results (OKR)', 'PFV-OKR-1', 'ACTIVE', '5'),
  ('PFP-MBO', '1', 'MBO', 'Management by Objectives (MBO)', 'PFV-MBO-1', 'ACTIVE', '5'),
  ('PFP-BSC', '1', 'BSC', 'Balanced Scorecard (BSC)', 'PFV-BSC-1', 'ACTIVE', '5')
ON CONFLICT (id) DO NOTHING;

INSERT INTO performance_profile_versions (id, profile_id, version_number, scoring_rule, weight_tolerance, visibility_default, config_json, effective_from, is_immutable, default_task_weight_pct)
VALUES
  ('PFV-OKR-1', 'PFP-OKR', 1, 'RATIO', 0.01, 'TEAM', '{"maxObjectives":5,"keyResultsPerObjective":4}'::jsonb, '2026-01-01', TRUE, 30),
  ('PFV-MBO-1', 'PFP-MBO', 1, 'RATIO', 0.01, 'TEAM', '{"requireSmartTargets":true}'::jsonb, '2026-01-01', TRUE, 30),
  ('PFV-BSC-1', 'PFP-BSC', 1, 'RATIO', 0.01, 'PUBLIC', '{"perspectives":["FINANCIAL","CUSTOMER","INTERNAL_PROCESS","LEARNING_GROWTH"]}'::jsonb, '2026-01-01', TRUE, 30)
ON CONFLICT (id) DO NOTHING;

-- 2. KPI Library (~154 KPIs across 7 departments, idempotent by company_id + name)
WITH depts AS (
  SELECT id, name, ROW_NUMBER() OVER (ORDER BY id) AS dn FROM departments WHERE company_id = 1
),
metrics AS (
  SELECT m.seq, m.label, m.unit, m.target_val, m.curr_val
  FROM (VALUES
    (1, 'Budget Variance Control', '%', 95, 92),
    (2, 'SLA Turnaround Compliance', '%', 98, 94),
    (3, 'Client Satisfaction (CSAT)', '%', 90, 88),
    (4, 'Process Cycle Time Reduction', '%', 25, 21),
    (5, 'Audit & Compliance Completion', '%', 100, 97),
    (6, 'Training & Certification Rate', '%', 95, 89),
    (7, 'Delivery Milestone Attainment', '%', 92, 86),
    (8, 'Defect & Rework Rate', '%', 5, 4),
    (9, 'Stakeholder NPS Score', 'Score', 75, 72),
    (10, 'Cost Optimisation Achievement', '%', 15, 13),
    (11, 'Documentation Completeness', '%', 100, 95),
    (12, 'Cross-Functional Collaboration Index', '%', 90, 87),
    (13, 'Incident Resolution Within SLA', '%', 96, 93),
    (14, 'Resource Utilisation Rate', '%', 85, 82),
    (15, 'Innovation & Automation Initiatives', 'Count', 4, 3),
    (16, 'Employee Engagement Pulse', '%', 85, 81),
    (17, 'Quarterly Forecast Accuracy', '%', 95, 91),
    (18, 'Vendor / Partner SLA Adherence', '%', 95, 90),
    (19, 'Knowledge Sharing Sessions Delivered', 'Count', 6, 5),
    (20, 'Risk Mitigation Action Closure', '%', 100, 94),
    (21, 'Project Deliverable On-Time Rate', '%', 92, 88),
    (22, 'Strategic Initiative Adoption', '%', 90, 84)
  ) AS m(seq, label, unit, target_val, curr_val)
)
INSERT INTO kpis (company_id, name, target, current, unit)
SELECT 1, d.name || ' — ' || m.label, m.target_val, m.curr_val, m.unit
FROM depts d CROSS JOIN metrics m
WHERE NOT EXISTS (
  SELECT 1 FROM kpis k WHERE k.company_id = 1 AND k.name = d.name || ' — ' || m.label
);

-- 3. Strategic & Departmental BSC Objectives (Cycle 4 - active BSC)
INSERT INTO performance_goals (
  id, tenant_id, cycle_id, framework, profile_version_id, owner_employee_id, org_unit_id,
  perspective_code, title, description, weight_pct, visibility, status, confidence_level,
  confidence_score, progress_pct, computed_score, rule_version_pinned, start_date, end_date,
  created_by, updated_by, is_demo
)
VALUES
  ('PG-STR-1', '1', '4', 'BSC', 'PFV-BSC-1', '5', '5', 'FINANCIAL', 'Grow Recurring Advisory Revenue by 22%', 'Expand enterprise retainers across Ghana and UK practices.', 30, 'PUBLIC', 'ACTIVE', 'ON_TRACK', 85, 82, 82, 'PFV-BSC-1', '2026-01-01', '2026-12-31', '5', '5', FALSE),
  ('PG-STR-2', '1', '4', 'BSC', 'PFV-BSC-1', '7', '7', 'CUSTOMER', 'Achieve 92% Enterprise Client Satisfaction', 'Maintain top-quartile NPS and zero SLA breaches.', 25, 'PUBLIC', 'ACTIVE', 'ON_TRACK', 88, 88, 88, 'PFV-BSC-1', '2026-01-01', '2026-12-31', '5', '7', FALSE),
  ('PG-STR-3', '1', '4', 'BSC', 'PFV-BSC-1', '9', '6', 'INTERNAL_PROCESS', 'Achieve 99.9% Platform Availability & Delivery Predictability', 'Standardise CI/CD, security gates, and project milestone tracking.', 25, 'PUBLIC', 'IN_PROGRESS', 'AT_RISK', 65, 68, 68, 'PFV-BSC-1', '2026-01-01', '2026-12-31', '5', '9', FALSE),
  ('PG-STR-4', '1', '4', 'BSC', 'PFV-BSC-1', '5', '9', 'LEARNING_GROWTH', 'Complete 95% Role Competency & Leadership Certifications', 'Upskill staff across Cloud, AI, and statutory compliance.', 20, 'PUBLIC', 'ACTIVE', 'ON_TRACK', 90, 91, 91, 'PFV-BSC-1', '2026-01-01', '2026-12-31', '5', '5', FALSE)
ON CONFLICT (id) DO NOTHING;

-- 4. Individual Performance Goals across the initial 54 employees (id 5..58)
--    2 goals per employee (108 goals): 1 OKR (cycle 2) + 1 BSC (cycle 4)
INSERT INTO performance_goals (
  id, tenant_id, cycle_id, framework, profile_version_id, owner_employee_id, org_unit_id,
  perspective_code, title, description, weight_pct, visibility, status, confidence_level,
  confidence_score, progress_pct, computed_score, rule_version_pinned, start_date, end_date,
  created_by, updated_by, is_demo
)
SELECT
  'PG-EMP-' || e.id || '-OKR',
  '1',
  '2',
  'OKR',
  'PFV-OKR-1',
  e.id::text,
  e.department_id::text,
  NULL,
  'Deliver ' || COALESCE(d.name, 'Practice') || ' Q1 Key Deliverables & Client Outcomes',
  'Execute assigned project deliverables and 1:1 action items within SLA.',
  50,
  'TEAM',
  CASE WHEN e.id % 5 = 0 THEN 'COMPLETED' WHEN e.id % 4 = 0 THEN 'AT_RISK' ELSE 'IN_PROGRESS' END,
  CASE WHEN e.id % 4 = 0 THEN 'AT_RISK' ELSE 'ON_TRACK' END,
  CASE WHEN e.id % 5 = 0 THEN 95 WHEN e.id % 4 = 0 THEN 62 ELSE 80 END,
  CASE WHEN e.id % 5 = 0 THEN 94 WHEN e.id % 4 = 0 THEN 58 WHEN e.id % 3 = 0 THEN 78 ELSE 84 END,
  CASE WHEN e.id % 5 = 0 THEN 94 WHEN e.id % 4 = 0 THEN 58 WHEN e.id % 3 = 0 THEN 78 ELSE 84 END,
  'PFV-OKR-1',
  '2026-01-01',
  '2026-03-31',
  '5',
  e.id::text,
  FALSE
FROM employees e
LEFT JOIN departments d ON d.id = e.department_id
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58
ON CONFLICT (id) DO NOTHING;

INSERT INTO performance_goals (
  id, tenant_id, cycle_id, framework, profile_version_id, owner_employee_id, org_unit_id,
  perspective_code, title, description, weight_pct, visibility, status, confidence_level,
  confidence_score, progress_pct, computed_score, rule_version_pinned, start_date, end_date,
  created_by, updated_by, is_demo
)
SELECT
  'PG-EMP-' || e.id || '-BSC',
  '1',
  '4',
  'BSC',
  'PFV-BSC-1',
  e.id::text,
  e.department_id::text,
  CASE (e.id % 4)
    WHEN 0 THEN 'FINANCIAL'
    WHEN 1 THEN 'CUSTOMER'
    WHEN 2 THEN 'INTERNAL_PROCESS'
    ELSE 'LEARNING_GROWTH'
  END,
  'Advance ' || COALESCE(d.name, 'Department') || ' Operational Excellence & Quality',
  'Demonstrate measurable execution across assigned projects, gigs, and core KPIs.',
  50,
  'TEAM',
  CASE WHEN e.id % 6 = 0 THEN 'COMPLETED' WHEN e.id % 7 = 0 THEN 'AT_RISK' ELSE 'ACTIVE' END,
  CASE WHEN e.id % 7 = 0 THEN 'AT_RISK' ELSE 'ON_TRACK' END,
  CASE WHEN e.id % 6 = 0 THEN 92 WHEN e.id % 7 = 0 THEN 64 ELSE 82 END,
  CASE WHEN e.id % 6 = 0 THEN 91 WHEN e.id % 7 = 0 THEN 61 ELSE 80 END,
  CASE WHEN e.id % 6 = 0 THEN 91 WHEN e.id % 7 = 0 THEN 61 ELSE 80 END,
  'PFV-BSC-1',
  '2026-01-01',
  '2026-12-31',
  '5',
  e.id::text,
  FALSE
FROM employees e
LEFT JOIN departments d ON d.id = e.department_id
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58
ON CONFLICT (id) DO NOTHING;

-- 5. Goal Measures & Progress Updates
INSERT INTO performance_goal_measures (id, goal_id, title, measure_type, scoring_rule, baseline, target, actual, unit, weight_pct)
SELECT
  'PGM-' || g.id,
  g.id,
  'Primary Achievement Metric',
  'PERCENTAGE',
  'RATIO',
  0,
  100,
  g.progress_pct,
  '%',
  100
FROM performance_goals g
WHERE g.tenant_id = '1' AND g.id LIKE 'PG-EMP-%'
ON CONFLICT (id) DO NOTHING;

INSERT INTO performance_goal_updates (id, goal_id, actor_employee_id, progress_pct, confidence_level, notes, blockers, next_steps)
SELECT
  'PGU-' || g.id,
  g.id,
  g.owner_employee_id,
  g.progress_pct,
  g.confidence_level,
  'Quarterly check-in recorded with supporting project and gig deliverables.',
  CASE WHEN g.confidence_level = 'AT_RISK' THEN 'Pending cross-team sign-off dependency.' ELSE NULL END,
  'Complete remaining milestone reviews before cycle close.'
FROM performance_goals g
WHERE g.tenant_id = '1' AND g.id LIKE 'PG-EMP-%'
ON CONFLICT (id) DO NOTHING;

-- 6. Assessments across the 54 employees (20 completed, 15 in_progress, 10 pending, 9 self_submitted)
INSERT INTO performance_assessments (
  id, tenant_id, cycle_id, employee_id, manager_employee_id, stage,
  self_rating, manager_rating, calibrated_rating, final_rating, rating_band, is_locked,
  self_submitted_at, manager_submitted_at, self_summary
)
SELECT
  'PA-2026-' || e.id,
  '1',
  '4',
  e.id::text,
  COALESCE((SELECT rl.manager_id::text FROM reporting_lines rl WHERE rl.company_id = 1 AND rl.employee_id = e.id AND rl.kind = 'solid' LIMIT 1), '5'),
  CASE
    WHEN (e.id - 5) < 20 THEN 'FINALIZED'
    WHEN (e.id - 5) < 35 THEN 'MANAGER_REVIEW'
    WHEN (e.id - 5) < 44 THEN 'SELF_SUBMITTED'
    ELSE 'SELF_PENDING'
  END,
  CASE WHEN (e.id - 5) < 44 THEN
    CASE (e.id % 5) WHEN 0 THEN 4.6 WHEN 1 THEN 4.2 WHEN 2 THEN 3.6 WHEN 3 THEN 3.2 ELSE 2.8 END
  ELSE NULL END,
  CASE WHEN (e.id - 5) < 35 THEN
    CASE (e.id % 5) WHEN 0 THEN 4.5 WHEN 1 THEN 4.0 WHEN 2 THEN 3.5 WHEN 3 THEN 2.6 ELSE 2.1 END
  ELSE NULL END,
  CASE WHEN (e.id - 5) < 20 THEN
    CASE (e.id % 5) WHEN 0 THEN 4.5 WHEN 1 THEN 4.0 WHEN 2 THEN 3.5 WHEN 3 THEN 2.6 ELSE 2.0 END
  ELSE NULL END,
  CASE WHEN (e.id - 5) < 20 THEN
    CASE (e.id % 5) WHEN 0 THEN 4.5 WHEN 1 THEN 4.0 WHEN 2 THEN 3.5 WHEN 3 THEN 2.6 ELSE 2.0 END
  ELSE NULL END,
  CASE WHEN (e.id - 5) < 20 THEN
    CASE (e.id % 5)
      WHEN 0 THEN 'Outstanding'
      WHEN 1 THEN 'Exceeds Expectations'
      WHEN 2 THEN 'Meets Expectations'
      WHEN 3 THEN 'Needs Improvement'
      ELSE 'Unsatisfactory'
    END
  ELSE NULL END,
  ((e.id - 5) < 20),
  CASE WHEN (e.id - 5) < 44 THEN NOW() - INTERVAL '10 days' ELSE NULL END,
  CASE WHEN (e.id - 5) < 35 THEN NOW() - INTERVAL '5 days' ELSE NULL END,
  CASE WHEN (e.id - 5) < 44 THEN 'Delivered assigned project milestones, gig outputs, and departmental KPIs.' ELSE NULL END
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58
ON CONFLICT (id) DO NOTHING;

INSERT INTO performance_manager_assessments (
  id, tenant_id, assessment_id, manager_id, acted_by_id, status, overall_rating,
  strengths, development_areas, recommended_actions, submitted_at
)
SELECT
  'PMA-2026-' || e.id,
  '1',
  'PA-2026-' || e.id,
  COALESCE((SELECT rl.manager_id::text FROM reporting_lines rl WHERE rl.company_id = 1 AND rl.employee_id = e.id AND rl.kind = 'solid' LIMIT 1), '5'),
  COALESCE((SELECT rl.manager_id::text FROM reporting_lines rl WHERE rl.company_id = 1 AND rl.employee_id = e.id AND rl.kind = 'solid' LIMIT 1), '5'),
  CASE WHEN (e.id - 5) < 20 THEN 'MANAGER_COMPLETE' ELSE 'MANAGER_DRAFT' END,
  CASE (e.id % 5) WHEN 0 THEN 4.5 WHEN 1 THEN 4.0 WHEN 2 THEN 3.5 WHEN 3 THEN 2.6 ELSE 2.1 END,
  'Strong ownership of project deliverables and cross-functional collaboration.',
  'Continue strengthening stakeholder escalation and documentation cadence.',
  'Enrol in advanced delivery leadership workshop in Q1 2027.',
  CASE WHEN (e.id - 5) < 20 THEN NOW() - INTERVAL '5 days' ELSE NULL END
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 39
ON CONFLICT (id) DO NOTHING;

-- 7. Calibration Session + 5 Moderation/Calibration Decisions + 1 Appeal
INSERT INTO performance_calibration_sessions (id, tenant_id, cycle_id, title, status, created_by)
VALUES ('PCS-2026-BSC', '1', '4', 'FY2026 Annual BSC Moderation & Calibration Committee', 'COMPLETED', '5')
ON CONFLICT (id) DO NOTHING;

INSERT INTO performance_calibration_decisions (id, session_id, assessment_id, pre_rating, post_rating, rationale, approver_employee_id)
VALUES
  ('PCD-01', 'PCS-2026-BSC', 'PA-2026-6', 4.6, 4.5, 'Aligned with cross-practice delivery benchmarks and project evidence.', '5'),
  ('PCD-02', 'PCS-2026-BSC', 'PA-2026-9', 4.2, 4.0, 'Self-rating exceeded peer cohort; moderated to Exceeds Expectations.', '5'),
  ('PCD-03', 'PCS-2026-BSC', 'PA-2026-12', 3.2, 2.6, 'Delayed milestone sign-off on Core Banking deliverable.', '5'),
  ('PCD-04', 'PCS-2026-BSC', 'PA-2026-15', 3.5, 3.8, 'Recognised additional gig leadership on Customer Experience Assessment.', '5'),
  ('PCD-05', 'PCS-2026-BSC', 'PA-2026-18', 2.8, 2.5, 'Consistent with incomplete KPI evidence.', '5')
ON CONFLICT (id) DO NOTHING;

INSERT INTO performance_appeals (id, assessment_id, employee_id, reason, status, resolution_notes, decided_by, resolved_at)
VALUES
  ('PAP-01', 'PA-2026-12', '12', 'Requesting re-evaluation of Core Banking milestone delay due to external vendor dependency.', 'UNDER_REVIEW', NULL, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 8. Link Project Deliverables to Performance Goals (KR/Goal linkage)
INSERT INTO deliverable_goal_links (company_id, deliverable_id, key_result_id, contribution_weight, linked_by)
SELECT 1, d.id, 'PG-STR-' || ((d.id % 4) + 1), 25, 5
FROM project_deliverables d
WHERE d.company_id = 1 AND d.source_ref LIKE 'SEED-DELIV-%-1'
LIMIT 4
ON CONFLICT (deliverable_id, key_result_id) DO NOTHING;

COMMIT;
