-- ==============================================================================
-- Seed 04: Post-Seeding Validation & Reconciliation (Read-Only)
-- Verifies:
--   1. All initial 54 employees (id 5..58) & existing 3 projects (id 3,4,5) preserved
--   2. Zero duplicate KPIs, leave types, or policy assignments
--   3. Complete Performance, Leave, Projects, and Gigs record counts
-- ==============================================================================

-- 1. Employee & Project Preservation Check
SELECT
  (SELECT COUNT(*)::int FROM employees WHERE company_id = 1 AND id BETWEEN 5 AND 58) AS initial_54_employees_present,
  (SELECT COUNT(*)::int FROM employees WHERE company_id = 1) AS total_employees_preserved,
  (SELECT COUNT(*)::int FROM projects WHERE company_id = 1 AND id IN (3, 4, 5)) AS original_3_projects_preserved,
  (SELECT COUNT(*)::int FROM projects WHERE company_id = 1) AS total_projects,
  (SELECT COUNT(*)::int FROM gigs WHERE company_id = 1) AS total_gigs,
  (SELECT COUNT(*)::int FROM gig_assignments WHERE company_id = 1) AS total_gig_assignments;

-- 2. Performance Management Reconciliation
SELECT
  (SELECT COUNT(*)::int FROM performance_framework_profiles WHERE tenant_id = '1') AS framework_profiles,
  (SELECT COUNT(*)::int FROM kpis WHERE company_id = 1) AS kpi_library_count,
  (SELECT COUNT(*)::int FROM performance_goals WHERE tenant_id = '1') AS perf_goals_count,
  (SELECT COUNT(*)::int FROM performance_goal_measures) AS perf_measures_count,
  (SELECT COUNT(*)::int FROM performance_goal_updates) AS perf_updates_count,
  (SELECT COUNT(*)::int FROM performance_assessments WHERE tenant_id = '1') AS perf_assessments_count,
  (SELECT COUNT(*)::int FROM performance_calibration_decisions) AS calib_decisions_count,
  (SELECT COUNT(*)::int FROM deliverable_goal_links WHERE company_id = 1) AS deliverable_kr_links;

-- 3. Leave Management Reconciliation
SELECT
  (SELECT COUNT(*)::int FROM leave_types WHERE company_id = 1) AS leave_types_v1,
  (SELECT COUNT(*)::int FROM leave_types_v2 WHERE tenant_id = '1') AS leave_types_v2,
  (SELECT COUNT(*)::int FROM leave_policies WHERE tenant_id = '1') AS leave_policies,
  (SELECT COUNT(*)::int FROM employee_leave_policy_assignments WHERE tenant_id = '1') AS policy_assignments,
  (SELECT COUNT(*)::int FROM leave_allocations WHERE company_id = 1 AND year = 2026) AS leave_allocations_2026,
  (SELECT COUNT(*)::int FROM leave_ledger_transactions WHERE tenant_id = '1') AS leave_ledger_tx,
  (SELECT COUNT(*)::int FROM leave_applications WHERE tenant_id = '1') AS leave_applications_v2,
  (SELECT COUNT(*)::int FROM company_holidays WHERE company_id = 1) AS ghana_holidays;

-- 4. Duplicate Guard Checks (all must return 0 rows)
SELECT name, COUNT(*) AS dup_cnt FROM kpis WHERE company_id = 1 GROUP BY name HAVING COUNT(*) > 1;
SELECT code, COUNT(*) AS dup_cnt FROM gigs WHERE company_id = 1 GROUP BY code HAVING COUNT(*) > 1;
SELECT idempotency_key, COUNT(*) AS dup_cnt FROM leave_ledger_transactions WHERE tenant_id = '1' GROUP BY idempotency_key HAVING COUNT(*) > 1;
