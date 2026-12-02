-- ==============================================================================
-- Migration 0042: 1:1 Meeting Action Items -> Key Result -> OKR Score Linkage
-- Supports:
--   - 1:1 meetings and discrete action items with status, due date, project ref
--   - Many-to-many ActionItem <-> KeyResult linkage with manager approval (Q6)
--   - Mid-period reassignments & cancellations with reason (BR-03, BR-04)
--   - Immutable append-only audit trail for meetings, actions, links & TCW
-- ==============================================================================

CREATE TABLE IF NOT EXISTS one_on_one_meetings (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  manager_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  period_id VARCHAR(64) NOT NULL,
  meeting_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT NOT NULL DEFAULT '',
  created_by INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_one_on_one_meetings_company_emp
  ON one_on_one_meetings (company_id, employee_id, period_id);

CREATE TABLE IF NOT EXISTS one_on_one_action_items (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  meeting_id INTEGER NULL REFERENCES one_on_one_meetings(id) ON DELETE SET NULL,
  period_id VARCHAR(64) NOT NULL,
  title VARCHAR(200) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  assignee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  creator_id INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  due_date DATE NOT NULL,
  priority VARCHAR(16) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
  status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  project_id INTEGER NULL,
  completed_at TIMESTAMPTZ NULL,
  completed_by INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  cancelled_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_one_on_one_actions_assignee
  ON one_on_one_action_items (company_id, assignee_id, period_id, status);

CREATE TABLE IF NOT EXISTS action_item_kr_links (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  action_item_id INTEGER NOT NULL REFERENCES one_on_one_action_items(id) ON DELETE CASCADE,
  kr_id VARCHAR(120) NOT NULL,
  linked_by INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  linked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approval_status VARCHAR(20) NOT NULL DEFAULT 'approved' CHECK (approval_status IN ('pending', 'approved', 'rejected')),
  approved_by INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ NULL,
  UNIQUE (action_item_id, kr_id)
);
CREATE INDEX IF NOT EXISTS idx_action_item_kr_links_kr
  ON action_item_kr_links (company_id, kr_id, approval_status);

CREATE TABLE IF NOT EXISTS action_item_reassignments (
  id SERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  action_item_id INTEGER NOT NULL REFERENCES one_on_one_action_items(id) ON DELETE CASCADE,
  from_employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  to_employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
  reassigned_by INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  effective_date DATE NOT NULL DEFAULT CURRENT_DATE,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Append-only immutable audit trail for 1:1 actions, KR links, and TCW changes.
CREATE TABLE IF NOT EXISTS one_on_one_audit_events (
  id BIGSERIAL PRIMARY KEY,
  company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  actor_employee_id INTEGER NULL REFERENCES employees(id) ON DELETE SET NULL,
  actor_role TEXT NOT NULL,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('meeting', 'action_item', 'kr_link', 'tcw_config')),
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  before_json JSONB NULL,
  after_json JSONB NULL,
  reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_one_on_one_audit_company
  ON one_on_one_audit_events (company_id, created_at DESC);

CREATE OR REPLACE FUNCTION one_on_one_audit_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'one_on_one_audit_events is append-only';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_one_on_one_audit_immutable ON one_on_one_audit_events;
CREATE TRIGGER trg_one_on_one_audit_immutable
  BEFORE UPDATE OR DELETE ON one_on_one_audit_events
  FOR EACH ROW EXECUTE FUNCTION one_on_one_audit_immutable();
