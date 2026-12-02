-- ==============================================================================
-- Seed 03: Leave Management Enhancement (Additive & Idempotent)
-- Target Population: Initial 54 employees (id 5..58, company_id = 1)
-- Preservation Guarantee:
--   - Does NOT delete or overwrite existing leave_types (id 1..3) or leave_requests (92 rows)
--   - Populates V2 leave policies, entitlements, ledger, applications, extensions,
--     resumptions, recalls, encashments, and project-coverage overlapping leave
-- ==============================================================================

BEGIN;

-- 1. Leave Types V2 (aligned with leave_types)
INSERT INTO leave_types_v2 (
  id, tenant_id, code, name, description, category, unit, paid_status,
  requires_reason, requires_document, requires_resumption, confidential,
  allow_encashment, allow_carry_forward, allow_accrual, jurisdiction,
  active, effective_from, created_by, updated_by
)
VALUES
  ('LT-ANNUAL', '1', 'ANNUAL', 'Annual Paid Leave', 'Regular annual paid employee leave', 'STATUTORY', 'DAYS', 'PAID', TRUE, FALSE, TRUE, FALSE, TRUE, TRUE, TRUE, 'GH', TRUE, '2026-01-01', '5', '5'),
  ('LT-SICK', '1', 'SICK', 'Sick Leave', 'Medical and illness leave', 'MEDICAL', 'DAYS', 'PAID', TRUE, TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, 'GH', TRUE, '2026-01-01', '5', '5'),
  ('LT-MATERNITY', '1', 'MATERNITY', 'Maternity Leave', 'Statutory maternity leave (12 weeks)', 'PARENTAL', 'DAYS', 'PAID', TRUE, TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, 'GH', TRUE, '2026-01-01', '5', '5'),
  ('LT-PATERNITY', '1', 'PATERNITY', 'Paternity Leave', 'Paternity leave on childbirth', 'PARENTAL', 'DAYS', 'PAID', TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, FALSE, 'GH', TRUE, '2026-01-01', '5', '5'),
  ('LT-COMPASSIONATE', '1', 'COMPASSIONATE', 'Compassionate Leave', 'Bereavement and qualifying family emergencies', 'FAMILY', 'DAYS', 'PAID', TRUE, TRUE, FALSE, TRUE, FALSE, FALSE, FALSE, 'GH', TRUE, '2026-01-01', '5', '5'),
  ('LT-STUDY', '1', 'STUDY', 'Study Leave', 'Professional certification & examination leave', 'DEVELOPMENT', 'DAYS', 'PAID', TRUE, TRUE, TRUE, FALSE, FALSE, FALSE, FALSE, 'GH', TRUE, '2026-01-01', '5', '5'),
  ('LT-UNPAID', '1', 'UNPAID', 'Unpaid Leave', 'Approved leave without salary', 'UNPAID', 'DAYS', 'UNPAID', TRUE, FALSE, TRUE, FALSE, FALSE, FALSE, FALSE, 'GH', TRUE, '2026-01-01', '5', '5'),
  ('LT-CASUAL', '1', 'CASUAL', 'Casual/Personal Leave', 'Short-duration personal leave', 'PERSONAL', 'DAYS', 'PAID', TRUE, FALSE, FALSE, FALSE, FALSE, FALSE, FALSE, 'GH', TRUE, '2026-01-01', '5', '5')
ON CONFLICT (id) DO NOTHING;

-- 2. Leave Policies & Versions (4 policies)
INSERT INTO leave_policies (id, tenant_id, code, name, owner, status, version, created_by)
VALUES
  ('LP-GEN', '1', 'POL-GEN', 'General Employee Leave Policy', 'People & Culture', 'ACTIVE', 1, '5'),
  ('LP-MGT', '1', 'POL-MGT', 'Management & Senior Staff Leave Policy', 'People & Culture', 'ACTIVE', 1, '5'),
  ('LP-CON', '1', 'POL-CON', 'Contract Employee Leave Policy', 'People & Culture', 'ACTIVE', 1, '5'),
  ('LP-PRB', '1', 'POL-PRB', 'Probationary Employee Leave Policy', 'People & Culture', 'ACTIVE', 1, '5')
ON CONFLICT (id) DO NOTHING;

INSERT INTO leave_policy_versions (
  id, policy_id, version_number, leave_type_id, jurisdiction_id, legal_entity_id,
  eligibility_json, entitlement_json, accrual_json, calculation_json,
  carry_forward_json, application_rules_json, effective_from, status, approved_by, approved_at, created_by
)
VALUES
  ('LPV-GEN-1', 'LP-GEN', 1, 'LT-ANNUAL', 'GH', 'COMP-SENRAB-GH', '{"categories":["permanent"]}'::jsonb, '{"annualDays":25}'::jsonb, '{"method":"monthly","ratePerMonth":2.08}'::jsonb, '{"excludeWeekends":true,"excludePublicHolidays":true}'::jsonb, '{"maxCarryForwardDays":5,"expiryMonth":3}'::jsonb, '{"minNoticeDays":5}'::jsonb, '2026-01-01', 'ACTIVE', '5', NOW(), '5'),
  ('LPV-MGT-1', 'LP-MGT', 1, 'LT-ANNUAL', 'GH', 'COMP-SENRAB-GH', '{"categories":["management","executive"]}'::jsonb, '{"annualDays":30}'::jsonb, '{"method":"annual_upfront"}'::jsonb, '{"excludeWeekends":true,"excludePublicHolidays":true}'::jsonb, '{"maxCarryForwardDays":10,"expiryMonth":3}'::jsonb, '{"minNoticeDays":3}'::jsonb, '2026-01-01', 'ACTIVE', '5', NOW(), '5'),
  ('LPV-CON-1', 'LP-CON', 1, 'LT-ANNUAL', 'GH', 'COMP-SENRAB-GH', '{"categories":["contract"]}'::jsonb, '{"annualDays":18}'::jsonb, '{"method":"monthly","ratePerMonth":1.5}'::jsonb, '{"excludeWeekends":true,"excludePublicHolidays":true}'::jsonb, '{"maxCarryForwardDays":0}'::jsonb, '{"minNoticeDays":7}'::jsonb, '2026-01-01', 'ACTIVE', '5', NOW(), '5'),
  ('LPV-PRB-1', 'LP-PRB', 1, 'LT-ANNUAL', 'GH', 'COMP-SENRAB-GH', '{"categories":["probation"]}'::jsonb, '{"annualDays":12}'::jsonb, '{"method":"monthly","ratePerMonth":1.0}'::jsonb, '{"excludeWeekends":true,"excludePublicHolidays":true}'::jsonb, '{"maxCarryForwardDays":0}'::jsonb, '{"minNoticeDays":5}'::jsonb, '2026-01-01', 'ACTIVE', '5', NOW(), '5')
ON CONFLICT (id) DO NOTHING;

-- 3. Assign Policies to all 54 initial employees (id 5..58)
INSERT INTO employee_leave_policy_assignments (id, tenant_id, employee_id, policy_version_id, effective_from, reason, created_by)
SELECT
  'ELPA-' || e.id,
  '1',
  e.id::text,
  CASE
    WHEN LOWER(e.role) LIKE '%manager%' OR LOWER(e.role) LIKE '%executive%' OR LOWER(e.role) LIKE '%head%' OR LOWER(e.role) LIKE '%admin%' THEN 'LPV-MGT-1'
    WHEN e.id % 10 = 0 THEN 'LPV-CON-1'
    WHEN e.id % 13 = 0 THEN 'LPV-PRB-1'
    ELSE 'LPV-GEN-1'
  END,
  '2026-01-01',
  '2026 annual policy assignment',
  '5'
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58
ON CONFLICT (id) DO NOTHING;

-- 4. Leave Allocations (integer table) for 2026 where missing
INSERT INTO leave_allocations (company_id, employee_id, leave_type_id, year, total_days, used_days)
SELECT
  1,
  e.id,
  1,
  2026,
  CASE
    WHEN LOWER(e.role) LIKE '%manager%' OR LOWER(e.role) LIKE '%executive%' OR LOWER(e.role) LIKE '%head%' OR LOWER(e.role) LIKE '%admin%' THEN 30
    ELSE 25
  END,
  COALESCE((SELECT SUM(lr.requested_days) FROM leave_requests lr WHERE lr.company_id = 1 AND lr.employee_id = e.id AND lr.leave_type_id = 1 AND lr.status = 'approved'), 0)
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58
  AND NOT EXISTS (SELECT 1 FROM leave_allocations la WHERE la.company_id = 1 AND la.employee_id = e.id AND la.leave_type_id = 1 AND la.year = 2026);

-- 5. Entitlement Periods & Ledger Transactions (V2)
INSERT INTO leave_entitlement_periods (
  id, tenant_id, employee_id, leave_type_id, policy_version_id,
  period_start, period_end, opening_quantity, allocated_quantity, accrued_quantity, status
)
SELECT
  'LEP-2026-' || e.id,
  '1',
  e.id::text,
  'LT-ANNUAL',
  CASE
    WHEN LOWER(e.role) LIKE '%manager%' OR LOWER(e.role) LIKE '%executive%' OR LOWER(e.role) LIKE '%head%' OR LOWER(e.role) LIKE '%admin%' THEN 'LPV-MGT-1'
    ELSE 'LPV-GEN-1'
  END,
  '2026-01-01',
  '2026-12-31',
  CASE WHEN e.id % 3 = 0 THEN 4 ELSE 2 END,
  25,
  25,
  'OPEN'
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58
ON CONFLICT (id) DO NOTHING;

INSERT INTO leave_ledger_transactions (
  id, tenant_id, employee_id, leave_type_id, entitlement_period_id,
  transaction_type, quantity, unit, effective_date, source_type, source_id,
  idempotency_key, policy_version_id, reason, created_by
)
SELECT
  'LLT-OPEN-' || e.id,
  '1',
  e.id::text,
  'LT-ANNUAL',
  'LEP-2026-' || e.id,
  'OPENING',
  25,
  'DAYS',
  '2026-01-01',
  'ANNUAL_ENTITLEMENT',
  '2026',
  'SEED-OPEN-2026-' || e.id,
  'LPV-GEN-1',
  '2026 annual opening entitlement',
  '5'
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58
ON CONFLICT (id) DO NOTHING;

INSERT INTO leave_ledger_transactions (
  id, tenant_id, employee_id, leave_type_id, entitlement_period_id,
  transaction_type, quantity, unit, effective_date, source_type, source_id,
  idempotency_key, policy_version_id, reason, created_by
)
SELECT
  'LLT-CF-' || e.id,
  '1',
  e.id::text,
  'LT-ANNUAL',
  'LEP-2026-' || e.id,
  'CARRY_FORWARD_IN',
  CASE WHEN e.id % 3 = 0 THEN 4 ELSE 2 END,
  'DAYS',
  '2026-01-02',
  'CARRY_FORWARD',
  '2025',
  'SEED-CF-2026-' || e.id,
  'LPV-GEN-1',
  '2025 unused balance carried forward',
  '5'
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 58 AND e.id <= 24
ON CONFLICT (id) DO NOTHING;

-- 6. Leave Applications covering all workflow scenarios (including project-team overlap & handover)
INSERT INTO leave_applications (
  id, tenant_id, employee_id, leave_type_id, application_number, policy_version_id,
  period_start, period_end, partial_day, requested_quantity, calculated_quantity, unit,
  resumption_date, reason, proposed_relief_employee_id, handover_notes, status,
  balance_snapshot_json, calculation_snapshot_json, submitted_at, approved_at, version
)
VALUES
  ('LA-2026-01', '1', '10', 'LT-ANNUAL', 'LVA-2026-0001', 'LPV-GEN-1', '2026-12-14', '2026-12-18', 'FULL', 5, 5, 'DAYS', '2026-12-21', 'Year-end family break (overlaps Core Banking sprint)', '11', 'Handover of Core Banking API gateway PRs to Kwame.', 'PENDING_STAGE', '{"available":18}'::jsonb, '{"excludedWeekends":2}'::jsonb, NOW() - INTERVAL '2 days', NULL, 1),
  ('LA-2026-02', '1', '11', 'LT-ANNUAL', 'LVA-2026-0002', 'LPV-GEN-1', '2026-12-15', '2026-12-17', 'FULL', 3, 3, 'DAYS', '2026-12-18', 'Personal travel (overlaps with employee #10 on same project)', '12', 'System Testing gig coverage arranged with QA team.', 'PENDING_STAGE', '{"available":15}'::jsonb, '{"excludedWeekends":0}'::jsonb, NOW() - INTERVAL '1 day', NULL, 1),
  ('LA-2026-03', '1', '14', 'LT-ANNUAL', 'LVA-2026-0003', 'LPV-GEN-1', '2026-08-10', '2026-08-14', 'FULL', 5, 5, 'DAYS', '2026-08-17', 'Annual rest', '15', 'Completed sprint handover.', 'RESUMED', '{"available":20}'::jsonb, '{"excludedWeekends":0}'::jsonb, '2026-07-25', '2026-07-28', 1),
  ('LA-2026-04', '1', '16', 'LT-ANNUAL', 'LVA-2026-0004', 'LPV-GEN-1', '2026-09-07', '2026-09-11', 'FULL', 5, 5, 'DAYS', '2026-09-14', 'Scheduled leave', '17', 'Handover notes logged.', 'APPROVED', '{"available":19}'::jsonb, '{"excludedWeekends":0}'::jsonb, '2026-08-20', '2026-08-22', 1),
  ('LA-2026-05', '1', '20', 'LT-ANNUAL', 'LVA-2026-0005', 'LPV-GEN-1', '2026-10-05', '2026-10-16', 'FULL', 10, 10, 'DAYS', '2026-10-19', 'Extended vacation (rejected due to critical milestone)', NULL, NULL, 'REJECTED', '{"available":12}'::jsonb, '{"excludedWeekends":2}'::jsonb, '2026-09-25', NULL, 1),
  ('LA-2026-06', '1', '22', 'LT-ANNUAL', 'LVA-2026-0006', 'LPV-GEN-1', '2026-11-02', '2026-11-04', 'FULL', 3, 3, 'DAYS', '2026-11-05', 'Cancelled travel plans', NULL, NULL, 'CANCELLED', '{"available":22}'::jsonb, '{"excludedWeekends":0}'::jsonb, '2026-10-15', NULL, 1),
  ('LA-2026-07', '1', '25', 'LT-MATERNITY', 'LVA-2026-0007', 'LPV-GEN-1', '2026-06-01', '2026-08-21', 'FULL', 60, 60, 'DAYS', '2026-08-24', 'Statutory maternity leave', '26', 'Full client portfolio handover completed.', 'CLOSED', '{"available":84}'::jsonb, '{"excludedWeekends":24}'::jsonb, '2026-05-01', '2026-05-05', 1),
  ('LA-2026-08', '1', '28', 'LT-UNPAID', 'LVA-2026-0008', 'LPV-GEN-1', '2026-11-16', '2026-11-20', 'FULL', 5, 5, 'DAYS', '2026-11-23', 'Unpaid family sabbatical', NULL, NULL, 'APPROVED', '{"available":0}'::jsonb, '{"unpaid":true}'::jsonb, '2026-11-01', '2026-11-03', 1)
ON CONFLICT (id) DO NOTHING;

-- 7. Extensions, Resumptions, Recalls, Adjustments & Encashments
INSERT INTO leave_extension_requests (id, tenant_id, original_application_id, employee_id, additional_start_date, additional_end_date, additional_quantity, revised_resumption_date, reason, status)
VALUES ('LEX-01', '1', 'LA-2026-04', '16', '2026-09-14', '2026-09-15', 2, '2026-09-16', 'Flight rescheduling extension', 'APPROVED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO leave_resumptions (id, tenant_id, application_id, employee_id, scheduled_return_date, actual_return_date, resumption_status, variance_days, manager_verified_by, manager_verified_at)
VALUES ('LRS-01', '1', 'LA-2026-03', '14', '2026-08-17', '2026-08-17', 'RESUMED', 0, '5', NOW())
ON CONFLICT (id) DO NOTHING;

INSERT INTO leave_recall_events (id, tenant_id, application_id, employee_id, recall_reason, requested_return_date, actual_return_date, unused_days_restored, initiated_by, status)
VALUES ('LRC-01', '1', 'LA-2026-04', '16', 'Urgent client production cutover support', '2026-09-11', '2026-09-11', 1, '5', 'CREDITED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO leave_encashment_requests (id, tenant_id, employee_id, leave_type_id, requested_days, retained_balance_days, daily_rate_amount, total_payout_amount, currency, payroll_code, payment_status)
VALUES ('LEN-01', '1', '7', 'LT-ANNUAL', 5, 15, 650, 3250, 'GHS', 'LVE-ENCASH-2026', 'APPROVED_OUTBOX')
ON CONFLICT (id) DO NOTHING;

INSERT INTO leave_balance_adjustments (company_id, employee_id, leave_type_id, plan_year, days, reason, adjusted_by)
SELECT 1, e.id, 1, 2026, 2, 'Compensatory time-off credit for weekend release support', 5
FROM employees e
WHERE e.company_id = 1 AND e.id BETWEEN 5 AND 14
  AND NOT EXISTS (
    SELECT 1 FROM leave_balance_adjustments lba
    WHERE lba.company_id = 1 AND lba.employee_id = e.id AND lba.plan_year = 2026 AND lba.reason = 'Compensatory time-off credit for weekend release support'
  );

COMMIT;
