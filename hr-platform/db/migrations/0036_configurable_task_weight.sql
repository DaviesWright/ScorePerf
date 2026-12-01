-- ==============================================================================
-- Migration 0036: Configurable Task Completion Weight per Framework & Objective
-- ==============================================================================

ALTER TABLE performance_profile_versions
  ADD COLUMN IF NOT EXISTS default_task_weight_pct NUMERIC(5,2) NOT NULL DEFAULT 30.00
  CHECK (default_task_weight_pct >= 0 AND default_task_weight_pct <= 100);

ALTER TABLE performance_goals
  ADD COLUMN IF NOT EXISTS task_weight_override_pct NUMERIC(5,2) NULL
  CHECK (task_weight_override_pct IS NULL OR (task_weight_override_pct >= 0 AND task_weight_override_pct <= 100));
