-- ==============================================================================
-- Migration 0043: Project Management Dashboard (External Source Sync + KR Links)
-- Supports:
--   - External source metadata on projects (owner, department, source_ref, sync)
--   - Synced project_deliverables, deliverable_assignments, project_sprints,
--     and sprint_allocations (read-only from external connector; archive on delete)
--   - ScoReview-owned deliverable_goal_links (never overwritten by sync)
--   - Connector config & sync run audit/alerting for HR Admin
-- ==============================================================================

ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS owner_employee_id INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS department_id INTEGER NULL REFERENCES departments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_system VARCHAR(64) NULL,
  ADD COLUMN IF NOT EXISTS source_ref VARCHAR(160) NULL,
  ADD COLUMN IF NOT EXISTS start_date DATE NULL,
  ADD COLUMN IF NOT EXISTS target_end_date DATE NULL,
  ADD COLUMN IF NOT EXISTS last_synced_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_company_source_ref
  ON projects (company_id, source_system, source_ref)
  WHERE source_system IS NOT NULL AND source_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS project_deliverables (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title VARCHAR(255) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  owner_employee_id INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  due_date DATE NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'not_started'
    CHECK (status IN ('not_started', 'in_progress', 'done', 'blocked', 'cancelled')),
  completion_pct NUMERIC(5, 2) NOT NULL DEFAULT 0
    CHECK (completion_pct >= 0 AND completion_pct <= 100),
  source_ref VARCHAR(160) NULL,
  last_synced_at TIMESTAMPTZ NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_project_deliverables_source
  ON project_deliverables (company_id, project_id, source_ref)
  WHERE source_ref IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_project_deliverables_project
  ON project_deliverables (company_id, project_id, is_archived, status);

CREATE TABLE IF NOT EXISTS deliverable_assignments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  deliverable_id INTEGER NOT NULL REFERENCES project_deliverables(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  role VARCHAR(24) NOT NULL CHECK (role IN ('responsible', 'contributor', 'reviewer')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (deliverable_id, employee_id, role)
);
CREATE INDEX IF NOT EXISTS idx_deliverable_assignments_emp
  ON deliverable_assignments (company_id, employee_id);

CREATE TABLE IF NOT EXISTS project_sprints (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name VARCHAR(200) NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  source_ref VARCHAR(160) NULL,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  last_synced_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_project_sprints_source
  ON project_sprints (company_id, project_id, source_ref)
  WHERE source_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS sprint_allocations (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  sprint_id INTEGER NOT NULL REFERENCES project_sprints(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  deliverable_id INTEGER NOT NULL REFERENCES project_deliverables(id) ON DELETE CASCADE,
  allocation_pct NUMERIC(5, 2) NOT NULL CHECK (allocation_pct >= 0 AND allocation_pct <= 100),
  UNIQUE (sprint_id, employee_id, deliverable_id)
);
CREATE INDEX IF NOT EXISTS idx_sprint_allocations_emp
  ON sprint_allocations (company_id, employee_id);

CREATE TABLE IF NOT EXISTS deliverable_goal_links (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  deliverable_id INTEGER NOT NULL REFERENCES project_deliverables(id) ON DELETE CASCADE,
  key_result_id VARCHAR(120) NOT NULL,
  contribution_weight NUMERIC(5, 2) NULL
    CHECK (contribution_weight IS NULL OR (contribution_weight >= 0 AND contribution_weight <= 100)),
  linked_by INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (deliverable_id, key_result_id)
);
CREATE INDEX IF NOT EXISTS idx_deliverable_goal_links_kr
  ON deliverable_goal_links (company_id, key_result_id);

CREATE TABLE IF NOT EXISTS project_connector_configs (
  company_id INTEGER PRIMARY KEY REFERENCES companies(id) ON DELETE CASCADE,
  connector_name VARCHAR(64) NOT NULL DEFAULT 'jira',
  sync_interval_hours INTEGER NOT NULL DEFAULT 6 CHECK (sync_interval_hours >= 1 AND sync_interval_hours <= 168),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_sync_at TIMESTAMPTZ NULL,
  last_sync_status VARCHAR(24) NOT NULL DEFAULT 'never'
    CHECK (last_sync_status IN ('never', 'ok', 'failed', 'auth_failed')),
  last_error TEXT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS project_sync_runs (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  connector_name VARCHAR(64) NOT NULL,
  triggered_by VARCHAR(24) NOT NULL CHECK (triggered_by IN ('scheduler', 'manual')),
  actor_employee_id INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('ok', 'failed', 'auth_failed')),
  projects_synced INTEGER NOT NULL DEFAULT 0,
  deliverables_synced INTEGER NOT NULL DEFAULT 0,
  archived_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_project_sync_runs_company
  ON project_sync_runs (company_id, started_at DESC);
